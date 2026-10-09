import type { Rule } from '../rules/RuleEvaluator';

// Type-boosting plates, gems-free boosters and incenses: PS data/items.ts charcoal onBasePower chainModify([4915, 4096])
const typeBooster = (type: string, multiplier: number | string = "4915/4096"): Rule[] => [
  {
    event: { id: "passive", parameters: { owner: "Attacker" } },
    conditions: [
      { id: "check_move_type", parameters: { operator: "Equal To", value: type } }
    ],
    actions: [
      { id: "multiply_damage", parameters: { multiplier, step: "Base Power" } }
    ]
  }
];

// Helper to create type-reduction berry rules (halves super-effective damage and consumes berry)
const typeReductionBerry = (type: string): Rule[] => [
  // 1. PS data/items.ts occaberry onSourceModifyDamage: halves a super-effective hit on the holder
  {
    event: { id: "passive", parameters: { owner: "Target" } },
    conditions: [
      { id: "check_move_type", parameters: { operator: "Equal To", value: type } },
      { id: "check_type_effectiveness", parameters: { operator: "Super Effective" } }
    ],
    actions: [
      { id: "multiply_damage", parameters: { multiplier: 0.5 } }
    ]
  },
  // 2. Consume item on damage taken
  {
    event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
    conditions: [
      { id: "check_move_type", parameters: { operator: "Equal To", value: type } },
      { id: "check_type_effectiveness", parameters: { operator: "Super Effective" } }
    ],
    actions: [
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  }
];

// Helper to create pinch HP healing berries (restores 1/3 HP, or 2/3 HP if Ripen is active)
const pinchHpBerry = (stat: string): Rule[] => [
  // PS data/items.ts figyberry / wikiberry / magoberry / aguavberry / iapapaberry onEat: a nature that lowers `stat`
  // also confuses (listed first: the heal below lifts the HP over the line)
  {
    event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
    conditions: [
      { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 } },
      { id: "check_nature_lowers", parameters: { target: "self", operator: "Equal To", stat } }
    ],
    actions: [{ id: "apply_status", parameters: { target: "self", status_name: "Confused" } }]
  },
  // Group 0: No Ripen (heals 1/3)
  {
    event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
    conditions: [
      { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 0 },
      { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
    ],
    actions: [
      { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "1/3" } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  },
  // Group 1: Ripen (heals 2/3)
  {
    event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
    conditions: [
      { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 1 },
      { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
    ],
    actions: [
      { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "2/3" } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  }
];

// Helper to create pinch stat-boosting berries (+1 stage, or +2 stages if Ripen is active)
const pinchStatBerry = (stat: string): Rule[] => [
  // Group 0: No Ripen (+1 stage)
  {
    event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
    conditions: [
      { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 0 },
      { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
    ],
    actions: [
      { id: "modify_stat", parameters: { target: "self", stat, stages: 1 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  },
  // Group 1: Ripen (+2 stages)
  {
    event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
    conditions: [
      { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 1 },
      { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
    ],
    actions: [
      { id: "modify_stat", parameters: { target: "self", stat, stages: 2 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  }
];

// Helper to create status-curing berries (consumed). PS cheriberry etc. onUpdate: eaten as soon as the status lands
const statusCuringBerry = (status: string): Rule[] => [
  {
    event: { id: "on_update", parameters: {} },
    conditions: [
      { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: status } }
    ],
    actions: [
      { id: "cure_status", parameters: { target: "self", status_name: status } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  }
];

// Helper to create Speed-halving EV training items
// PS data/items.ts machobrace / power items: onModifySpe chainModify(0.5), ignoreKlutz
const speedHalver = (): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [
      { id: "multiply_stat", parameters: { stat: "Speed", multiplier: 0.5 } },
      { id: "ignores_klutz", parameters: {} }
    ]
  }
];

// The setter's weather / terrain lasts 8 turns instead of 5 (read by setFieldEffect)
const fieldExtender = (field: string, name: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [
      { id: "extend_field_duration", parameters: { field, name, turns: 8 } }
    ]
  }
];

// PS data/items.ts adamantcrystal / lustrousglobe / griseouscore / griseousorb onBasePower: chainModify([4915, 4096]) for
// the species' (any form) moves of its two types
const speciesBooster = (species: string, types: string[]): Rule[] => [
  {
    event: { id: "passive", parameters: { owner: "Attacker" } },
    conditions: types.flatMap((type, group) => [
      { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: species, include_forms: true }, group },
      { id: "check_move_type", parameters: { operator: "Equal To", value: type }, group }
    ]),
    actions: [{ id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Base Power" } }]
  }
];
// PS data/items.ts cornerstonemask / hearthflamemask / wellspringmask onBasePower: chainModify([4915, 4096]) for every
// move of an Ogerpon
const ogerponMask: Rule[] = [
  {
    event: { id: "passive", parameters: { owner: "Attacker" } },
    conditions: [{ id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "ogerpon", include_forms: true } }],
    actions: [{ id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Base Power" } }]
  }
];
// PS data/items.ts absorbbulb / cellbattery / luminousmoss / snowball onDamagingHit: a damaging hit of `type` raises
// `stat` by 1 and uses the item up
const typeHitBooster = (type: string, stat: string): Rule[] => [
  {
    event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
    conditions: [{ id: "check_move_type", parameters: { operator: "Equal To", value: type } }],
    actions: [
      { id: "modify_stat", parameters: { target: "self", stat, stages: 1 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  }
];
// PS data/items.ts electricseed / grassyseed / mistyseed / psychicseed onStart / onTerrainChange: the terrain raises
// `stat` by 1 and uses the seed up (checked after every action: on_update)
const terrainSeed = (terrain: string, stat: string): Rule[] => [
  {
    event: { id: "on_update", parameters: {} },
    conditions: [{ id: "check_terrain", parameters: { operator: "Equal To", value: terrain } }],
    actions: [
      { id: "modify_stat", parameters: { target: "self", stat, stages: 1 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ]
  }
];
export const ItemMechanics: Record<string, Rule[]> = {
  // --- Wave 6 held items (PS data/items.ts) ---
  "pixie-plate": typeBooster("fairy"),
  "fairy-feather": typeBooster("fairy"),
  "adamant-crystal": speciesBooster("dialga", ["steel", "dragon"]),
  "lustrous-globe": speciesBooster("palkia", ["water", "dragon"]),
  "griseous-orb": speciesBooster("giratina", ["ghost", "dragon"]),
  "griseous-core": speciesBooster("giratina", ["ghost", "dragon"]),
  "cornerstone-mask": ogerponMask,
  "hearthflame-mask": ogerponMask,
  "wellspring-mask": ogerponMask,
  // PS data/items.ts normalgem.onSourceTryPrimaryHit: a damaging Normal move (not a Pledge combination) uses the gem up
  // for a 1.3x boost (gem condition onBasePower chainModify([5325, 4096])) for the whole move
  "normal-gem": [
    { event: { id: "passive", parameters: { owner: "Attacker" } }, conditions: [
      { id: "check_move_type", parameters: { operator: "Equal To", value: "normal" } },
      { id: "check_move_category", parameters: { operator: "Not Equal To", value: "status" } }
    ], actions: [{ id: "multiply_damage", parameters: { multiplier: "5325/4096", step: "Base Power" } }] },
    { event: { id: "on_after_move", parameters: {} }, conditions: [
      { id: "check_move_type", parameters: { operator: "Equal To", value: "normal" } },
      { id: "check_move_category", parameters: { operator: "Not Equal To", value: "status" } }
    ], actions: [{ id: "consume_held_item", parameters: { target: "self", log_text: "💎 [name]'s Normal Gem strengthened its move!" } }] }
  ],
  // PS data/items.ts punchingglove: onBasePower chainModify([4506, 4096]) for punch moves; onModifyMove deletes their contact flag
  "punching-glove": [
    { event: { id: "passive", parameters: { owner: "Attacker" } }, conditions: [
      { id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "punch" } }
    ], actions: [
      { id: "multiply_damage", parameters: { multiplier: "4506/4096", step: "Base Power" } },
      { id: "prevents_contact", parameters: {} }
    ] }
  ],
  "absorb-bulb": typeHitBooster("water", "Special Attack"),
  "cell-battery": typeHitBooster("electric", "Attack"),
  "luminous-moss": typeHitBooster("water", "Special Defense"),
  "snowball": typeHitBooster("ice", "Attack"),
  // PS data/items.ts weaknesspolicy.onDamagingHit: a super-effective hit: +2 Atk, +2 SpA, used up
  "weakness-policy": [
    { event: { id: "on_damage_taken", parameters: { damage_type: "Any" } }, conditions: [
      { id: "check_type_effectiveness", parameters: { operator: "Super Effective" } }
    ], actions: [
      { id: "modify_stat", parameters: { target: "self", stat: "Attack", stages: 2 } },
      { id: "modify_stat", parameters: { target: "self", stat: "Special Attack", stages: 2 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ] }
  ],
  // PS data/items.ts rockyhelmet.onDamagingHit: a contact move's user loses baseMaxhp / 6 (with an ability's too)
  "rocky-helmet": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "contact_recoil", parameters: { percent: "1/6" } }] }
  ],
  // PS data/items.ts airballoon: Ground immunity while held (sim/pokemon.ts isGrounded); onDamagingHit pops it
  "air-balloon": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "levitate_ground_immune", parameters: {} }] },
    { event: { id: "on_damage_taken", parameters: { damage_type: "Any" } }, conditions: [], actions: [
      { id: "consume_held_item", parameters: { target: "self", log_text: "🎈 [name]'s Air Balloon popped!" } }
    ] }
  ],
  "electric-seed": terrainSeed("Electric", "Defense"),
  "grassy-seed": terrainSeed("Grassy", "Defense"),
  "misty-seed": terrainSeed("Misty", "Special Defense"),
  "psychic-seed": terrainSeed("Psychic", "Special Defense"),
  // PS data/items.ts roomservice onStart / onAnyPseudoWeatherChange: Trick Room lowers Speed by 1, used up
  "room-service": [
    { event: { id: "on_update", parameters: {} }, conditions: [{ id: "check_room", parameters: { operator: "Equal To", value: "Trick Room" } }], actions: [
      { id: "modify_stat", parameters: { target: "self", stat: "Speed", stages: -1 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ] }
  ],
  // PS data/items.ts throatspray.onAfterMoveSecondarySelf: after a sound move, +1 SpA, used up
  "throat-spray": [
    { event: { id: "on_after_move", parameters: {} }, conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "sound" } }], actions: [
      { id: "modify_stat", parameters: { target: "self", stat: "Special Attack", stages: 1 } },
      { id: "consume_held_item", parameters: { target: "self" } }
    ] }
  ],
  // PS data/items.ts clearamulet.onTryBoost: other Pokémon can't lower the holder's stats
  "clear-amulet": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "immunity", parameters: { immunity_type: "Stat Changes", stat: "all" } }] }
  ],
  // PS data/items.ts ejectbutton / redcard onAfterMoveSecondary: hurt by a foe's move -> the holder / the attacker leaves
  "eject-button": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "eject_on_hit", parameters: { who: "self" } }] }],
  // PS data/items.ts ejectpack.onAfterBoost / onAnyAfterMove / onResidual: a lowered stat switches the holder out
  // (not after Parting Shot: `this.activeMove?.id === 'partingshot'`)
  "eject-pack": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "eject_on_drop", parameters: { except_moves: "Parting Shot" } }] }],
  "red-card": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "eject_on_hit", parameters: { who: "attacker" } }] }],
  // PS data/items.ts assaultvest: onModifySpD chainModify(1.5); onDisableMove: no Status moves (Me First excepted)
  "assault-vest": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [
      { id: "multiply_stat", parameters: { stat: "Sp. Def", multiplier: 1.5 } },
      { id: "disable_status_moves", parameters: { except: "Me First" } }
    ] }
  ],
  // PS data/items.ts eviolite onModifyDef / onModifySpD: chainModify(1.5) if pokemon.baseSpecies.nfe
  "eviolite": [
    { event: { id: "passive", parameters: {} }, conditions: [{ id: "check_nfe", parameters: { target: "self", operator: "Equal To" } }], actions: [
      { id: "multiply_stat", parameters: { stat: "Defense", multiplier: 1.5 } },
      { id: "multiply_stat", parameters: { stat: "Sp. Def", multiplier: 1.5 } }
    ] }
  ],
  // PS data/items.ts utilityumbrella + sim/pokemon.ts effectiveWeather: the holder ignores sun and rain (their damage
  // changes on its side, Weather Ball, Solar Beam, Hydration, Rain Dish, Chlorophyll, Swift Swim...)
  "utility-umbrella": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "ignore_weather", parameters: { weathers: "Sun,Rain" } }] }],
  // PS data/items.ts abilityshield: onSetAbility null; Neutralizing Gas / Gastro Acid (sim/pokemon.ts ignoringAbility) and
  // Mold Breaker (sim/battle.ts suppressingAbility) don't reach the holder's ability
  "ability-shield": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "protect_ability", parameters: {} }] }],
  // PS data/items.ts ringtarget onNegateImmunity false: the holder's type immunities are gone
  "ring-target": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "negate_type_immunity", parameters: {} }] }],
  // PS data/items.ts adrenalineorb.onAfterBoost: Intimidate (even blocked) -> +1 Speed, used up
  "adrenaline-orb": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "intimidate_reaction", parameters: { stat: "Speed", stages: 1, even_if_blocked: true, consume: true } }] }],
  // PS data/items.ts floatstone.onModifyWeight: trunc(weighthg / 2)
  "float-stone": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "modify_weight", parameters: { multiplier: "1/2" } }] }
  ],
  // --- TYPE BOOSTERS & PLATES ---
  // PS data/items.ts adamantorb / lustrousorb / souldew onBasePower chainModify([4915, 4096])
  "adamant-orb": [
    // PS adamantorb.onBasePower: baseSpecies.num === 483 (Dialga) && Steel or Dragon
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "dialga", include_forms: true }, group: 0 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "steel" }, group: 0 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "dialga", include_forms: true }, group: 1 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "dragon" }, group: 1 }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Base Power" } }
      ]
    }
  ],
  "lustrous-orb": [
    // PS lustrousorb.onBasePower: baseSpecies.num === 484 (Palkia) && Water or Dragon
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "palkia", include_forms: true }, group: 0 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "water" }, group: 0 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "palkia", include_forms: true }, group: 1 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "dragon" }, group: 1 }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Base Power" } }
      ]
    }
  ],
  "soul-dew": [
    // PS souldew.onBasePower: Latios or Latias && Psychic or Dragon
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "latios", include_forms: true }, group: 0 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "psychic" }, group: 0 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "latios", include_forms: true }, group: 1 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "dragon" }, group: 1 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "latias", include_forms: true }, group: 2 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "psychic" }, group: 2 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "latias", include_forms: true }, group: 3 },
        { id: "check_move_type", parameters: { operator: "Equal To", value: "dragon" }, group: 3 }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Base Power" } }
      ]
    }
  ],

  // Plates
  "draco-plate": typeBooster("dragon"),
  "dread-plate": typeBooster("dark"),
  "earth-plate": typeBooster("ground"),
  "fist-plate": typeBooster("fighting"),
  "flame-plate": typeBooster("fire"),
  "icicle-plate": typeBooster("ice"),
  "insect-plate": typeBooster("bug"),
  "iron-plate": typeBooster("steel"),
  "meadow-plate": typeBooster("grass"),
  "mind-plate": typeBooster("psychic"),
  "sky-plate": typeBooster("flying"),
  "splash-plate": typeBooster("water"),
  "spooky-plate": typeBooster("ghost"),
  "stone-plate": typeBooster("rock"),
  "toxic-plate": typeBooster("poison"),
  "zap-plate": typeBooster("electric"),

  // Regular Type Boosters
  "black-belt": typeBooster("fighting"),
  "black-glasses": typeBooster("dark"),
  "charcoal": typeBooster("fire"),
  "dragon-fang": typeBooster("dragon"),
  "hard-stone": typeBooster("rock"),
  "magnet": typeBooster("electric"),
  "metal-coat": typeBooster("steel"),
  "miracle-seed": typeBooster("grass"),
  "mystic-water": typeBooster("water"),
  "never-melt-ice": typeBooster("ice"),
  "poison-barb": typeBooster("poison"),
  "sharp-beak": typeBooster("flying"),
  "silk-scarf": typeBooster("normal"),
  "silver-powder": typeBooster("bug"),
  "soft-sand": typeBooster("ground"),
  "spell-tag": typeBooster("ghost"),
  "twisted-spoon": typeBooster("psychic"),

  // Incenses
  "wave-incense": typeBooster("water"),
  "sea-incense": typeBooster("water"),
  "rose-incense": typeBooster("grass"),
  "rock-incense": typeBooster("rock"),
  "odd-incense": typeBooster("psychic"),

  // --- STAT MULTIPLIERS (CHOICE & OTHERS) ---
  "choice-specs": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Sp. Atk", multiplier: 1.5 } },
        { id: "choice_lock", parameters: {} }
      ]
    }
  ],
  "choice-scarf": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Speed", multiplier: 1.5 } },
        { id: "choice_lock", parameters: {} }
      ]
    }
  ],
  "choice-band": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Attack", multiplier: 1.5 } },
        { id: "choice_lock", parameters: {} }
      ]
    }
  ],
  "loaded-dice": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "multi_hit_min", parameters: { min_hits: 4 } }
      ]
    }
  ],
  "light-ball": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "pikachu", include_forms: true } }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Attack", multiplier: 2.0 } },
        { id: "multiply_stat", parameters: { stat: "Sp. Atk", multiplier: 2.0 } }
      ]
    }
  ],
  "thick-club": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "cubone", include_forms: true }, group: 0 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "marowak", include_forms: true }, group: 1 }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Attack", multiplier: 2.0 } }
      ]
    }
  ],
  "metal-powder": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "ditto" } }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Defense", multiplier: 2.0 } }
      ]
    }
  ],
  "quick-powder": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "ditto" } }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Speed", multiplier: 2.0 } }
      ]
    }
  ],

  // --- PINCH HP & STAT BERRIES ---
  "aguav-berry": pinchHpBerry("special-defense"),
  "figy-berry": pinchHpBerry("attack"),
  "iapapa-berry": pinchHpBerry("defense"),
  "mago-berry": pinchHpBerry("speed"),
  "wiki-berry": pinchHpBerry("special-attack"),

  "liechi-berry": pinchStatBerry("Attack"),
  "ganlon-berry": pinchStatBerry("Defense"),
  "petaya-berry": pinchStatBerry("Sp. Atk"),
  "apicot-berry": pinchStatBerry("Sp. Def"),
  "salac-berry": pinchStatBerry("Speed"),
  "lansat-berry": [
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 } }
      ],
      actions: [
        // PS data/items.ts lansatberry onEat: pokemon.addVolatile('focusenergy') (crit stage +2)
        { id: "apply_status", parameters: { target: "self", status_name: "Focus Energy" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "starf-berry": [
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 } },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" } }
      ],
      actions: [
        // PS data/items.ts starfberry.onEat: +2 to a random stat below +6 (the table picks)
        { id: "boost_random_stat", parameters: { target: "self", stages: 2 } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 25 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 } },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" } }
      ],
      actions: [
        // Ripen doubles it (PS ripen.onTryEatItem / onChangeBoost: +4)
        { id: "boost_random_stat", parameters: { target: "self", stages: 4 } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],

  // --- STATUS BERRIES ---
  "chesto-berry": statusCuringBerry("sleep"),
  "cheri-berry": statusCuringBerry("paralysis"),
  "pecha-berry": statusCuringBerry("poison"),
  "rawst-berry": statusCuringBerry("burn"),
  "aspear-berry": statusCuringBerry("freeze"),
  "persim-berry": statusCuringBerry("confusion"),
  "lum-berry": [
    {
      event: { id: "on_update", parameters: {} },
      conditions: [
        { id: "check_status", parameters: { target: "self", operator: "Any Status" } },
        { id: "check_status", group: 1, parameters: { target: "self", operator: "Specific Status", status_value: "confusion" } }
      ],
      actions: [
        { id: "cure_status", parameters: { target: "self", status_name: "major" } },
        { id: "cure_status", parameters: { target: "self", status_name: "confusion" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "leppa-berry": [
    {
      event: { id: "on_turn_start", parameters: {} },
      conditions: [],
      actions: [] // PP restoration berry, passive catch-all or empty triggers in battle
    }
  ],

  // --- TYPE-REDUCTION BERRIES ---
  "occa-berry": typeReductionBerry("fire"),
  "passho-berry": typeReductionBerry("water"),
  "wacan-berry": typeReductionBerry("electric"),
  "rindo-berry": typeReductionBerry("grass"),
  "yache-berry": typeReductionBerry("ice"),
  "chople-berry": typeReductionBerry("fighting"),
  "kebia-berry": typeReductionBerry("poison"),
  "shuca-berry": typeReductionBerry("ground"),
  "coba-berry": typeReductionBerry("flying"),
  "payapa-berry": typeReductionBerry("psychic"),
  "tanga-berry": typeReductionBerry("bug"),
  "charti-berry": typeReductionBerry("rock"),
  "kasib-berry": typeReductionBerry("ghost"),
  "haban-berry": typeReductionBerry("dragon"),
  "colbur-berry": typeReductionBerry("dark"),
  "babiri-berry": typeReductionBerry("steel"),
  "roseli-berry": typeReductionBerry("fairy"),
  // PS data/items.ts chilanberry onSourceModifyDamage
  "chilan-berry": [
    {
      event: { id: "passive", parameters: { owner: "Target" } },
      conditions: [
        { id: "check_move_type", parameters: { operator: "Equal To", value: "normal" } }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: 0.5 } }
      ]
    },
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { operator: "Equal To", value: "normal" } }
      ],
      actions: [
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],

  // --- SPEED-HALVING EV ITEMS ---
  "macho-brace": speedHalver(),
  "power-anklet": speedHalver(),
  "power-band": speedHalver(),
  "power-belt": speedHalver(),
  "power-bracer": speedHalver(),
  "power-lens": speedHalver(),
  "power-weight": speedHalver(),

  // --- DEFENSE & ORB ITEMS ---
  "focus-sash": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Equal To", threshold: 100 } }
      ],
      actions: [
        { id: "survive_fatal_hit", parameters: { target: "self" } }
      ]
    }
  ],
  "focus-band": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_chance", parameters: { chance: 10 } }
      ],
      actions: [
        // PS focusband.onDamage: no useItem, so it is never used up
        { id: "survive_fatal_hit", parameters: { target: "self", consume: false } }
      ]
    }
  ],
  // PS data/items.ts covertcloak.onModifySecondaries: secondaries.filter(effect => !!effect.self); an item, so Mold
  // Breaker doesn't get past it
  // PS data/moves.ts stealthrock / spikes / toxicspikes / stickyweb onSwitchIn: `pokemon.hasItem('heavydutyboots')` -> no effect
  "heavy-duty-boots": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "bypass_hazard", parameters: { hazard: "all" } }
      ]
    }
  ],
  "covert-cloak": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "shield_dust_effect", parameters: { target: "self" } }
      ]
    }
  ],
  "safety-goggles": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "powder_immunity", parameters: { target: "self" } },
        // PS safetygoggles.onImmunity: 'sandstorm' / 'hail' too
        { id: "immunity", parameters: { immunity_type: "Sandstorm Damage" } },
        { id: "immunity", parameters: { immunity_type: "Hail Damage" } }
      ]
    }
  ],
  "flame-orb": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        { id: "check_status", parameters: { target: "self", operator: "No Status" } }
      ],
      actions: [
        { id: "apply_status", parameters: { target: "self", status_name: "burn" } }
      ]
    }
  ],
  "toxic-orb": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        { id: "check_status", parameters: { target: "self", operator: "No Status" } }
      ],
      actions: [
        { id: "apply_status", parameters: { target: "self", status_name: "badly poisoned" } }
      ]
    }
  ],

  // --- CLASSIC HELD ITEMS ---
  "leftovers": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "1/16" } },
        { id: "display_badge", parameters: { target: "self", text: "[name]'s Leftovers restored HP!" } }
      ]
    }
  ],
  "life-orb": [
    {
      // PS data/items.ts lifeorb onModifyDamage: chainModify([5324, 4096]) on the holder's attacks
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "5324/4096", step: "Damage" } }
      ]
    },
    {
      // PS data/items.ts lifeorb onAfterMoveSecondarySelf: once per move, damaging moves only
      event: { id: "on_after_move", parameters: {} },
      conditions: [
        { id: "check_move_category", parameters: { operator: "Not Equal To", value: "status" } }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "self", damage_type: "Percent Max HP", amount: "10" } }
      ]
    }
  ],
  "berry-juice": [
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 50 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 50 } }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Flat HP", amount: "20" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "black-sludge": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        { id: "check_type", parameters: { target: "self", operator: "Equal To", type_value: "Poison" } }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "1/16" } },
        { id: "display_badge", parameters: { target: "self", text: "[name]'s Black Sludge restored HP!" } }
      ]
    },
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        { id: "check_type", parameters: { target: "self", operator: "Not Equal To", type_value: "Poison" } }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "self", damage_type: "Percent Max HP", amount: "1/8" } },
        { id: "display_badge", parameters: { target: "self", text: "[name] took damage from its Black Sludge!" } }
      ]
    }
  ],
  // PS data/items.ts brightpowder onModifyAccuracy chainModify([3686, 4096]) on moves at the holder
  "bright-powder": [
    {
      event: { id: "passive", parameters: { owner: "Target" } },
      conditions: [],
      actions: [{ id: "modify_accuracy", parameters: { multiplier: "3686/4096" } }]
    }
  ],
  // PS data/items.ts laxincense onModifyAccuracy chainModify([3686, 4096]) on moves at the holder
  "lax-incense": [
    {
      event: { id: "passive", parameters: { owner: "Target" } },
      conditions: [],
      actions: [{ id: "modify_accuracy", parameters: { multiplier: "3686/4096" } }]
    }
  ],
  // PS data/items.ts expertbelt onModifyDamage chainModify([4915, 4096])
  "expert-belt": [
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [
        { id: "check_type_effectiveness", parameters: { operator: "Super Effective" } }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Damage" } }
      ]
    }
  ],
  // PS data/items.ts muscleband onBasePower chainModify([4505, 4096])
  "muscle-band": [
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [
        { id: "check_move_category", parameters: { operator: "Equal To", value: "Physical" } }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "4505/4096", step: "Base Power" } }
      ]
    }
  ],
  // PS data/items.ts wiseglasses onBasePower chainModify([4505, 4096])
  "wise-glasses": [
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [
        { id: "check_move_category", parameters: { operator: "Equal To", value: "Special" } }
      ],
      actions: [
        { id: "multiply_damage", parameters: { multiplier: "4505/4096", step: "Base Power" } }
      ]
    }
  ],
  // PS data/items.ts metronome.condition.onModifyDamage: dmgMod [4096, 4915, 5734, 6553, 7372, 8192][min(5, streak)]
  "metronome": [
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [{ id: "check_move_category", parameters: { operator: "Not Equal To", value: "status" } }],
      actions: [{ id: "multiply_damage", parameters: { multiplier: "floor(4096 * (1 + 0.2 * min(5, [user.move_streak]))) / 4096", step: "Damage" } }]
    }
  ],
  // PS data/items.ts quickclaw.onFractionalPriority: a 20% roll for +0.1 (not a Mycelium Might status move)
  "quick-claw": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_move_category", parameters: { operator: "Not Equal To", value: "status" }, group: 0 },
        { id: "check_ability", parameters: { target: "self", operator: "Not Equal To", value: "mycelium-might" }, group: 1 }
      ],
      actions: [{ id: "moves_first_in_bracket", parameters: { chance: 20 } }]
    }
  ],
  // PS data/items.ts widelens onSourceModifyAccuracy chainModify([4505, 4096])
  "wide-lens": [
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [],
      actions: [{ id: "modify_accuracy", parameters: { multiplier: "4505/4096" } }]
    }
  ],
  // PS data/items.ts zoomlens onSourceModifyAccuracy: chainModify([4915, 4096]) if the target won't move after this (queue.willMove)
  "zoom-lens": [
    {
      event: { id: "passive", parameters: { owner: "Attacker" } },
      conditions: [{ id: "check_will_move", parameters: { target: "target", operator: "Not Equal To" } }],
      actions: [{ id: "modify_accuracy", parameters: { multiplier: "4915/4096" } }]
    }
  ],
  "sticky-barb": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [],
      actions: [
        { id: "deal_damage", parameters: { target: "self", damage_type: "Percent Max HP", amount: "1/8" } }
      ]
    }
  ],
  "oran-berry": [
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 50 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 50 }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Flat HP", amount: "10" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 50 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 50 }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Flat HP", amount: "20" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "sitrus-berry": [
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 50 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 50 }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "25" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    {
      event: { id: "on_hp_drops_below", parameters: { threshold: 50 } },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 50 }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "50" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],

  // --- CATCH ITEMS (POKE BALLS) ---
  // Registered with empty lists since they don't have battle/turn rules
  "poke-ball": [],
  "great-ball": [],
  "ultra-ball": [],
  "master-ball": [],
  "safari-ball": [],
  "net-ball": [],
  "dive-ball": [],
  "nest-ball": [],
  "repeat-ball": [],
  "timer-ball": [],
  "luxury-ball": [],
  "premier-ball": [],
  "dusk-ball": [],
  "heal-ball": [],
  "quick-ball": [],
  "fast-ball": [],
  "level-ball": [],
  "lure-ball": [],
  "heavy-ball": [],
  "love-ball": [],
  "friend-ball": [],
  "moon-ball": [],
  "sport-ball": [],
  "dream-ball": [],
  "beast-ball": [],
  "cherish-ball": [],
  "park-ball": [],

  // --- OTHER UTILITY / DECORATIVE ITEMS (EMPTY TRIGGERS) ---
  "belue-berry": [],
  "bluk-berry": [],
  "cornn-berry": [],
  "durin-berry": [],
  "grepa-berry": [],
  "hondew-berry": [],
  "magost-berry": [],
  "nanab-berry": [],
  "nomel-berry": [],
  "pamtre-berry": [],
  "pinap-berry": [],
  "pomeg-berry": [],
  "qualot-berry": [],
  "rabuta-berry": [],
  "razz-berry": [],
  "rowap-berry": [
    // Group 0: No Ripen (1/8 max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "special" }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "attacker", damage_type: "Flat HP", amount: "[target.max_hp] / 8" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    // Group 1: Ripen (1/4 max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "special" }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "attacker", damage_type: "Flat HP", amount: "[target.max_hp] / 4" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "spelon-berry": [],
  "tamato-berry": [],
  "watmel-berry": [],
  "wepear-berry": [],
  // PS data/conditions.ts raindance / sunnyday / sandstorm / hail / snowscape durationCallback: 8 turns when the setter
  // holds the matching rock; data/moves.ts *terrain durationCallback: Terrain Extender
  "damp-rock": fieldExtender("Weather", "rain"),
  "heat-rock": fieldExtender("Weather", "sun"),
  "smooth-rock": fieldExtender("Weather", "sandstorm"),
  "icy-rock": fieldExtender("Weather", "hail,snow"),
  "terrain-extender": fieldExtender("Terrain", "all"),
  // PS data/items.ts lightclay (read by reflect / lightscreen / auroraveil condition.durationCallback: 8 turns)
  "light-clay": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "extend_field_duration", parameters: { field: "Side Condition", name: "Reflect, Light Screen, Aurora Veil", turns: 8 } }] }
  ],
  "destiny-knot": [],
  // PS data/conditions.ts partiallytrapped.durationCallback: `if (source?.hasItem('gripclaw')) return 8;`
  "grip-claw": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "extend_status_duration", parameters: { status: "partially trapped", turns: 8 } }] }
  ],
  // PS data/conditions.ts partiallytrapped.onStart: `boundDivisor = source.hasItem('bindingband') ? 6 : 8`
  "binding-band": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "set_status_value", parameters: { status: "partially trapped", field: "divisor", value: 6 } }] }
  ],
  "sticky-barb-holder": [],
  "deep-sea-scale": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "clamperl" } }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Sp. Def", multiplier: 2.0 } }
      ]
    }
  ],
  "deep-sea-tooth": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "clamperl" } }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Sp. Atk", multiplier: 2.0 } }
      ]
    }
  ],
  "enigma-berry": [
    // Group 0: No Ripen (heals 25% max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_type_effectiveness", parameters: { operator: "Super Effective" }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "25" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    // Group 1: Ripen (heals 50% max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_type_effectiveness", parameters: { operator: "Super Effective" }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent Max HP", amount: "50" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "micle-berry": [
    // 1. Passive Accuracy boost
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Accuracy", multiplier: 1.2 } }
      ]
    },
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "multiply_stat", parameters: { stat: "Accuracy", multiplier: 1.4 } }
      ]
    },
    // 2. Consume item on turn end if HP is low
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 } }
      ],
      actions: [
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  // PS data/items.ts custapberry.onFractionalPriority: at <= 1/4 HP the berry is eaten for +0.1 (not a Mycelium Might status move)
  // PS data/items.ts custapberry.onFractionalPriority: at <= 1/4 HP the berry is eaten for +0.1 (not a Mycelium Might status move)
  "custap-berry": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 0 },
        { id: "check_move_category", parameters: { operator: "Not Equal To", value: "status" }, group: 0 },
        { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 }, group: 1 },
        { id: "check_ability", parameters: { target: "self", operator: "Not Equal To", value: "mycelium-might" }, group: 1 }
      ],
      actions: [{ id: "moves_first_in_bracket", parameters: { consume: true } }]
    }
  ],
  "kee-berry": [
    // Group 0: No Ripen (+1 Defense)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "physical" }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "modify_stat", parameters: { target: "self", stat: "Defense", stages: 1 } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    // Group 1: Ripen (+2 Defense)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "physical" }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "modify_stat", parameters: { target: "self", stat: "Defense", stages: 2 } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "maranga-berry": [
    // Group 0: No Ripen (+1 Sp. Def)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "special" }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "modify_stat", parameters: { target: "self", stat: "Sp. Def", stages: 1 } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    // Group 1: Ripen (+2 Sp. Def)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "special" }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "modify_stat", parameters: { target: "self", stat: "Sp. Def", stages: 2 } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "jaboca-berry": [
    // Group 0: No Ripen (1/8 max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "physical" }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "attacker", damage_type: "Flat HP", amount: "[target.max_hp] / 8" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    // Group 1: Ripen (1/4 max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "physical" }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "attacker", damage_type: "Flat HP", amount: "[target.max_hp] / 4" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "rowap-berry-extra": [
    // Group 0: No Ripen (1/8 max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "special" }, group: 0 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Not Equal To", property_name: "ripen_active" }, group: 0 }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "attacker", damage_type: "Flat HP", amount: "[target.max_hp] / 8" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    // Group 1: Ripen (1/4 max HP)
    {
      event: { id: "on_damage_taken", parameters: { damage_type: "Any" } },
      conditions: [
        { id: "check_move_type", parameters: { move_property: "Category", value: "special" }, group: 1 },
        { id: "check_dynamic_property", parameters: { target: "self", operator: "Equal To", property_name: "ripen_active" }, group: 1 }
      ],
      actions: [
        { id: "deal_damage", parameters: { target: "attacker", damage_type: "Flat HP", amount: "[target.max_hp] / 4" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "power-herb": [],
  // PS data/items.ts boosterenergy.onUpdate: Protosynthesis outside sun / Quark Drive outside Electric Terrain uses the
  // item and gets the boost volatile (fromBooster: it lasts until switch-out). onUpdate ~ entry and each turn start here.
  "booster-energy": ["on_enter_field", "on_turn_start"].flatMap(event => [
    {
      event: { id: event, parameters: {} },
      conditions: [
        { id: "check_ability", parameters: { target: "self", operator: "Equal To", value: "protosynthesis" } },
        { id: "check_weather", parameters: { operator: "Not Exactly", weather_value: "Sunshine" } }
      ],
      actions: [
        { id: "apply_status", parameters: { target: "self", status_name: "Protosynthesis" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    {
      event: { id: event, parameters: {} },
      conditions: [
        { id: "check_ability", parameters: { target: "self", operator: "Equal To", value: "quark-drive" } },
        { id: "check_terrain", parameters: { operator: "Not Equal To", value: "Electric" } }
      ],
      actions: [
        { id: "apply_status", parameters: { target: "self", status_name: "Quark Drive" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ]),
  "white-herb": [
    {
      event: { id: "on_enter_field", parameters: {} },
      conditions: [
        { id: "check_stat_stage", parameters: { target: "self", stat: "any", operator: "Less Than", stage: 0 } }
      ],
      actions: [
        { id: "restore_lowered_stats", parameters: { target: "self" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    {
      event: { id: "on_stat_drop", parameters: {} },
      conditions: [
        { id: "check_stat_stage", parameters: { target: "self", stat: "any", operator: "Less Than", stage: 0 } }
      ],
      actions: [
        { id: "restore_lowered_stats", parameters: { target: "self" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  // PS data/items.ts mirrorherb.onFoeAfterBoost / onUse: copies a foe's stat rises once, then is used up
  "mirror-herb": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "opportunist", parameters: { consume: true } }] }
  ],
  // PS sim/battle.ts checkMoveMakesContact: attacker.hasItem('protectivepads') -> no contact effects
  "protective-pads": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "prevents_contact", parameters: {} }] }
  ],
  "mental-herb": [
    // PS data/items.ts mentalherb onUpdate: any of attract, taunt, encore, torment, disable, healblock -> remove them all (not confusion)
    {
      event: { id: "on_turn_start", parameters: {} },
      conditions: [
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "attract" }, group: 0 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "taunt" }, group: 1 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "encore" }, group: 2 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "torment" }, group: 3 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "disable" }, group: 4 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "heal block" }, group: 5 }
      ],
      actions: [
        { id: "cure_status", parameters: { target: "self", status_name: "attract" } },
        { id: "cure_status", parameters: { target: "self", status_name: "taunt" } },
        { id: "cure_status", parameters: { target: "self", status_name: "encore" } },
        { id: "cure_status", parameters: { target: "self", status_name: "torment" } },
        { id: "cure_status", parameters: { target: "self", status_name: "disable" } },
        { id: "cure_status", parameters: { target: "self", status_name: "heal block" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    },
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "attract" }, group: 0 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "taunt" }, group: 1 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "encore" }, group: 2 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "torment" }, group: 3 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "disable" }, group: 4 },
        { id: "check_status", parameters: { target: "self", operator: "Specific Status", status_value: "heal block" }, group: 5 }
      ],
      actions: [
        { id: "cure_status", parameters: { target: "self", status_name: "attract" } },
        { id: "cure_status", parameters: { target: "self", status_name: "taunt" } },
        { id: "cure_status", parameters: { target: "self", status_name: "encore" } },
        { id: "cure_status", parameters: { target: "self", status_name: "torment" } },
        { id: "cure_status", parameters: { target: "self", status_name: "disable" } },
        { id: "cure_status", parameters: { target: "self", status_name: "heal block" } },
        { id: "consume_held_item", parameters: { target: "self" } }
      ]
    }
  ],
  "shed-shell": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "can_bypass_trapping", parameters: { target: "self" } }
      ]
    }
  ],
  "shell-bell": [
    {
      // PS data/items.ts shellbell onAfterMoveSecondarySelf: heal(move.totalDamage / 8), truncated, once per move
      event: { id: "on_after_move", parameters: {} },
      conditions: [
        { id: "check_move_bp", parameters: { operator: "Greater Than", value: 0 } }
      ],
      actions: [
        { id: "restore_hp", parameters: { target: "self", heal_type: "Percent of Damage Dealt", amount: "12.5", rounding: "Floor" } }
      ]
    }
  ],
  "lucky-punch": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "chansey" } }
      ],
      actions: [
        { id: "focus_critical_rate", parameters: { target: "self" } }
      ]
    }
  ],
  "stick": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "farfetchd" }, group: 0 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "farfetch-d" }, group: 1 }
      ],
      actions: [
        { id: "focus_critical_rate", parameters: { target: "self" } }
      ]
    }
  ],
  // PS data/items.ts leek onModifyCritRatio: +2 for Farfetch'd (any form) and Sirfetch'd
  "leek": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "farfetchd" }, group: 0 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "farfetchd-galar" }, group: 1 },
        { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "sirfetchd" }, group: 2 }
      ],
      actions: [
        { id: "focus_critical_rate", parameters: { target: "self" } }
      ]
    }
  ],
  "kings-rock": [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [
        { id: "check_move_bp", parameters: { operator: "Greater Than", value: 0 } }
      ],
      actions: [
        { id: "apply_status", parameters: { target: "target", status_name: "Flinched", chance: 10 } }
      ]
    }
  ],
  "razor-claw": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "boost_critical_stage", parameters: { target: "self" } }
      ]
    }
  ],
  "razor-fang": [
    {
      event: { id: "on_attack_hit", parameters: { move_type: "Any" } },
      conditions: [
        { id: "check_move_bp", parameters: { operator: "Greater Than", value: 0 } }
      ],
      actions: [
        { id: "apply_status", parameters: { target: "target", status_name: "Flinched", chance: 10 } }
      ]
    }
  ],
  "lagging-tail": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "moves_last", parameters: { target: "self" } }
      ]
    }
  ],
  "big-root": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "draining_boost", parameters: { target: "self" } }
      ]
    }
  ],
  "full-incense": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "moves_last", parameters: { target: "self" } }
      ]
    }
  ],
  "iron-ball": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "is_grounded", parameters: { target: "self" } },
        { id: "multiply_stat", parameters: { stat: "Speed", multiplier: 0.5 } }
      ]
    }
  ],
  "kelpsy-berry": [],
  "scope-lens": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "boost_critical_stage", parameters: { target: "self" } }
      ]
    }
  ]
};

