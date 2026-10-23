import { campaignRegistry } from './registry';
import type { Rule } from '../rules/ruleBasics';

/** How long an official condition lasts (see StatusDurations). */
export interface StatusDuration {
  /** Fixed length: PS `duration`, counted down at the end of each turn; the condition ends when it reaches 0. */
  turns?: number;
  /** Or the DM rolls the length in this range (rollFor), plus `add` (also added to a rule's fixed duration). */
  roll?: [number, number];
  add?: number;
  /** Counted down before each of the holder's moves instead (PS slp statusState.time, confusion time). */
  before_move?: boolean;
  /** The message when it runs out. */
  end_text?: string;
  /** The roll prompt ([name] = the Pokémon). */
  label?: string;
  /** Turns added when the Pokémon has already acted this turn (PS taunt/encore onStart: `!this.queue.willMove(target)`). */
  if_acted?: number;
  /** Turns added when it is still to move this turn (PS disable.onStart: `this.queue.willMove(pokemon)`: duration--). */
  if_pending?: number;
  /** It works on the Pokémon's last move (PS encore / disable effectState.move); fails without one or on this flag. */
  last_move?: { fail_flag?: string };
  /** Starting numbers on the condition ([status.<field>] in its rules), e.g. the binding divisor. */
  values?: Record<string, number>;
  /** It ends (silently) once its source has left the field (PS partiallytrapped.onResidual: !source.isActive). */
  ends_with_source?: boolean;
  /** It only starts between a male and a female Pokémon (PS attract.condition.onStart); unknown genders are let through. */
  opposite_gender?: boolean;
  /** It fails unless this major status could start now: no major status and no immunity (PS yawn.onTryHit). */
  needs_status?: string;
  /** When it runs out it tries to set this status (PS yawn.condition.onEnd: trySetStatus('slp')). */
  end_status?: string;
  /** When it runs out the Pokémon faints (PS perishsong.condition.onEnd: target.faint()). */
  end_faint?: boolean;
  /** Logged at each end-of-turn tick that doesn't end it ([name], [turns] = turns left). */
  tick_text?: string;
  /** The Pokémon loses this type while it lasts (Normal if none is left); restored when it ends (PS roost.onType). */
  removes_type?: string;
  /** With removes_type: that type becomes this one instead of going (PS doubleshock / burnup setType: '???'). */
  replace_with?: string;
  /** It only starts on a Pokémon that isn't grounded (PS smackdown.condition.onStart: Flying, Levitate...). */
  needs_airborne?: boolean;
  /** Statuses it removes from the Pokémon as it starts; having one also counts as airborne (Smack Down vs Fly). */
  cancels?: string[];
  /** Using it again adds a layer (`layers`, from 1) up to this many (PS stockpile.condition.onRestart: layers++). */
  max_layers?: number;
  /** Each layer boosts these stats; the entry's `boosted` counts the layers that changed each one, and that many stages
   * are taken back when the status is cured (PS stockpile.condition onStart / onRestart effectState.def--, onEnd). */
  layer_boosts?: Record<string, number>;
  /** It ends after the holder's next move that isn't a one-hit KO (PS micleberry.condition.onSourceAccuracy). */
  ends_after_move?: boolean;
  /** It ends when the holder next tries to use a move (PS destinybond / grudge / glaiverush condition.onBeforeMove:
   * removeVolatile). */
  ends_on_own_move?: boolean;
  /** It only starts on a Pokémon with this status (Comatose counts as asleep) and ends, silently, once that status is
   * gone (PS nightmare.condition.onStart; sim/pokemon.ts cureStatus and conditions.ts slp: removeVolatile('nightmare')). */
  while_status?: string;
}

/**
 * Lengths of the official conditions, by PS id (ruleHelpers statusId). A condition stores its count as `turns_left`
 * (PS effectState.duration: sim/battle.ts fieldEvent('Residual') does `duration--` and ends it at 0, before its
 * residual effect). An apply_status `duration` / `duration_min`-`duration_max` overrides these (homebrew statuses).
 */
/**
 * Volatiles Baton Pass doesn't hand on (PS `noCopy: true` in data/moves.ts, conditions.ts and abilities.ts; sim/pokemon.ts
 * copyVolatileFrom skips them). Every other volatile goes to the replacement.
 */
export const BATON_PASS_NO_COPY = ['attract', 'counter', 'defensecurl', 'destinybond', 'disable', 'encore', 'foresight', 'glaiverush',
  'imprison', 'lockon', 'minimize', 'miracleeye', 'mirrorcoat', 'nightmare', 'saltcure', 'smackdown', 'spotlight', 'stockpile',
  'syrupbomb', 'torment', 'yawn', 'trapped', 'trapper', 'choicelock', 'commanded', 'commanding', 'flashfire', 'protosynthesis',
  'quarkdrive'];

/** The campaign's own conditions' lengths (ConditionClinic's durations panel), by lowercased name; useHomebrewSync
 *  fills it. Read through ruleHelpers statusDuration, which tries these first, so a homebrew status never overwrites an
 *  official entry. */
export const CustomStatusDurations: Record<string, StatusDuration | undefined> = campaignRegistry({});

/** The campaign's own conditions' kind (ConditionClinic's Volatile box), read by ruleHelpers isVolatileStatus /
 *  isMajorStatus; useHomebrewSync fills it. */
export const CustomStatusKinds: Record<string, { is_volatile: boolean }> = campaignRegistry({});

/** A campaign condition's table fields (ConditionClinic): its pill's abbreviation and colour (StatusTag), its cure text
 *  (the Compendium), and what it adds to a catch DC (utils/catchFormula.ts; negative = easier). useHomebrewSync fills it;
 *  read through ruleHelpers statusDisplay. */
export interface StatusDisplay { abbreviation?: string; color_hex?: string; cure_condition?: string; catch_dc_modifier?: number }
export const CustomStatusDisplay: Record<string, StatusDisplay> = campaignRegistry({});

export const StatusDurations: Record<string, StatusDuration> = {
  // PS data/conditions.ts flinch: duration 1 (it only stops a move later in the same turn)
  flinch: { turns: 1 },
  // PS data/moves.ts stockpile.condition: layers 1, onRestart layers++ (the move fails at 3: onTry)
  stockpile: { max_layers: 3, layer_boosts: { defense: 1, 'special-defense': 1 } },
  // PS data/items.ts micleberry.condition: duration 2, removed by the holder's next (non-OHKO) move
  micleberry: { turns: 2, ends_after_move: true },
  // PS data/moves.ts destinybond / grudge / glaiverush condition.onBeforeMove: removeVolatile, the holder's next move ends it
  destinybond: { ends_on_own_move: true },
  grudge: { ends_on_own_move: true },
  glaiverush: { ends_on_own_move: true },
  // PS slp.onStart: startTime = random(2, 5) ('1-3 turns'); onBeforeMove: time-- (twice with Early Bird), wakes at 0.
  // The DM rolls the turns asleep; turns_left = PS time. Rest sets time 3 (duration 2).
  slp: { roll: [1, 3], add: 1, before_move: true, end_text: '☀️ [name] woke up!', label: 'How many turns does [name] sleep?' },
  // PS confusion.onStart: time = random(2, 6) (3-5 from Axe Kick); onBeforeMove: time--, and at 0 it snaps out and acts
  confusion: { roll: [2, 5], before_move: true, end_text: '💫 [name] snapped out of its confusion!', label: "Roll [name]'s confusion counter (it snaps out when it runs down)" },
  // PS conditions.ts partiallytrapped: duration random(5, 7) ('4-5 turns' of damage), 8 with the source's Grip Claw;
  // boundDivisor 8, 6 with Binding Band; ends when the source leaves
  partiallytrapped: { roll: [4, 5], add: 1, values: { divisor: 8 }, ends_with_source: true, end_text: '🌀 [name] was freed!', label: 'How many turns is [name] trapped?' },
  // PS data/moves.ts protect.condition (and every variant): duration 1
  protect: { turns: 1 },
  // PS data/moves.ts endure.condition: duration 1
  endure: { turns: 1 },
  // PS data/conditions.ts stall: duration 2 (its counter is set by the stalling move, TurnMoveExecutor)
  stall: { turns: 2 },
  // PS data/moves.ts allyswitch.condition: duration 2, the same 1-in-counter restart as stall (TurnMoveExecutor stall_counter)
  allyswitch: { turns: 2 },
  // PS data/moves.ts uproar.condition: duration 3 (the turn it starts included), onLockMove 'uproar' (its move, kept as
  // `move` like Encore's), onEnd '-end Uproar'
  uproar: { turns: 3, last_move: {}, end_text: '😌 [name] calmed down.' },
  // PS moves.ts taunt.condition: duration 3, +1 if the target already moved this turn
  taunt: { turns: 3, if_acted: 1, end_text: "😤 [name]'s taunt wore off!" },
  // PS moves.ts encore.condition: duration 3, +1 if it already moved; fails on a failencore move or no last move
  encore: { turns: 3, if_acted: 1, last_move: { fail_flag: 'failencore' }, end_text: "🎶 [name]'s encore ended!" },
  // PS moves.ts disable.condition: duration 5, -1 if it is still to move this turn (or is the one moving: Cursed Body)
  disable: { turns: 5, if_pending: -1, last_move: {}, end_text: '🔓 [name] is no longer disabled!' },
  // PS moves.ts attract.condition: onStart fails unless one is male and the other female (Cute Charm too); onUpdate
  // ends it when the source leaves
  attract: { opposite_gender: true, ends_with_source: true, end_text: '💔 [name] got over its infatuation!' },
  // PS moves.ts nightmare.condition: only on a sleeping (or Comatose) Pokémon; it ends when it wakes
  nightmare: { while_status: 'slp' },
  // PS moves.ts magiccoat.condition: duration 1
  magiccoat: { turns: 1 },
  // PS moves.ts embargo.condition: duration 5
  embargo: { turns: 5, end_text: "🎒 [name] can use its item again!" },
  // PS moves.ts yawn: onTryHit fails if the target has a status or can't sleep; condition duration 2, onEnd
  // trySetStatus('slp') (so it falls asleep at the end of the next turn)
  yawn: { turns: 2, needs_status: 'Asleep', end_status: 'Asleep' },
  // PS moves.ts perishsong.condition: duration 4; onResidual shows the count left, onEnd faints
  // PS conditions.ts trapped (Mean Look, Block, Spirit Shackle...): ends when its source leaves (linked 'trapper')
  trapped: { ends_with_source: true },
  octolock: { ends_with_source: true },
  // PS data/moves.ts syrupbomb.condition: duration 4 (three Speed drops), ends when its source leaves (onUpdate)
  syrupbomb: { turns: 4, ends_with_source: true },
  // PS data/moves.ts throatchop.condition: duration 2
  throatchop: { turns: 2, end_text: '🗣️ [name] can use sound moves again!' },
  // PS data/moves.ts beakblast.condition: duration 1 (also removed after Beak Blast: onAfterMove)
  beakblast: { turns: 1 },
  // PS data/moves.ts lockon.condition: duration 2 (on the user; effectState.target = the locked target)
  lockon: { turns: 2 },
  // PS moves.ts roost: self volatileStatus 'roost', duration 1, onType removes Flying (Gen 5+: Normal if nothing is left)
  roost: { turns: 1, removes_type: 'flying' },
  // PS moves.ts doubleshock / burnup self.onHit: setType(types with Electric / Fire -> '???') until it switches out
  doubleshock: { removes_type: 'electric', replace_with: '???' },
  burnup: { removes_type: 'fire', replace_with: '???' },
  // PS moves.ts helpinghand.condition: duration 1, onBasePower chainModify([6144, 4096]) on the ally's moves this turn
  helpinghand: { turns: 1 },
  // PS moves.ts followme / ragepowder condition: duration 1 (the user draws the foes' single-target moves this turn)
  followme: { turns: 1 },
  ragepowder: { turns: 1 },
  // PS moves.ts smackdown.condition.onStart: fails unless the target is airborne or mid Fly / Bounce, which it cancels
  // (removeVolatile('fly' | 'bounce'), queue.cancelMove); grounded while it lasts
  smackdown: { needs_airborne: true, cancels: ['charging_fly', 'charging_bounce', 'semi_invulnerable_flying'] },
  // PS moves.ts healblock.condition: duration 5 (2 from Psychic Noise: ShowdownMoveRules); magnetrise: duration 5
  healblock: { turns: 5, end_text: "💚 [name]'s Heal Block wore off!" },
  magnetrise: { turns: 5, end_text: '🧲 [name]\'s electromagnetism wore off!' },
  perishsong: { turns: 4, end_faint: true, tick_text: "⏳ [name]'s perish count fell to [turns].", end_text: "💀 [name]'s perish count fell to 0!" }
};

const confusion: Rule[] = [
  // PS confusion.onBeforeMove (priority 3), after the counter (engine): '-activate', then a 33% self-hit
  // (getConfusionDamage(pokemon, 40)) that takes the place of the move
  {
    event: { id: "on_before_move", parameters: { priority: 3 } },
    conditions: [],
    actions: [{ id: "display_badge", parameters: { target: "self", text: "💫 [name] is confused!" } }]
  },
  {
    event: { id: "on_before_move", parameters: { priority: 3 } },
    conditions: [{ id: "check_chance", parameters: { chance: 33, override_key: "willHurtSelfInConfusion" } }],
    actions: [
      { id: "skip_turn", parameters: {} },
      { id: "confusion_self_damage", parameters: { target: "self" } }
    ]
  }
];

// PS data/conditions.ts frz: onBeforeMove thaws 20% of the time (the table rolls) or always with a defrost move
// (onModifyMove: Flame Wheel, Scald, Sacred Fire...); onDamagingHit thaws on a damaging Fire hit (not Polar Flare) and
// onAfterMoveSecondary on a thawsTarget move (Scald, Scorching Sands, Steam Eruption...).
const freeze: Rule[] = [
  {
    event: { id: "on_before_move", parameters: { priority: 10 } },
    conditions: [{ id: "check_move_flag", parameters: { flag_value: "defrost", operator: "Equal To" } }],
    actions: [
      { id: "cure_status", parameters: { target: "self", status_name: "freeze" } },
      { id: "display_badge", parameters: { target: "self", text: "🔥 [name] thawed itself out with its move!" } }
    ]
  },
    {
      event: { id: "on_before_move", parameters: { priority: 10 } },
      conditions: [
        { id: "check_move_flag", parameters: { flag_value: "defrost", operator: "Not Equal To" } },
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
      event: { id: "on_before_move", parameters: { priority: 10 } },
      conditions: [
        { id: "check_move_flag", parameters: { flag_value: "defrost", operator: "Not Equal To" } },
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
    },
  {
    event: { id: "on_hit_taken", parameters: { hit_result: "Damaged" } },
    conditions: [
      { id: "check_move_type", parameters: { operator: "Equal To", value: "Fire" } },
      { id: "check_move_name", parameters: { operator: "Not Equal To", value: "polar-flare" } }
    ],
    actions: [
      { id: "cure_status", parameters: { target: "self", status_name: "freeze" } },
      { id: "display_badge", parameters: { target: "self", text: "🔥 [name] was thawed out by the fire!" } }
    ]
  },
  {
    event: { id: "on_hit_taken", parameters: {} },
    conditions: [{ id: "check_move_flag", parameters: { flag_value: "thawstarget", operator: "Equal To" } }],
    actions: [
      { id: "cure_status", parameters: { target: "self", status_name: "freeze" } },
      { id: "display_badge", parameters: { target: "self", text: "🔥 [name] thawed out!" } }
    ]
  }
];

const sleep: Rule[] = [
  // PS slp.onBeforeMove (priority 10), after the counter (engine): 'cant' unless the move is sleepUsable (Sleep Talk, Snore)
  {
    event: { id: "on_before_move", parameters: { priority: 10 } },
    conditions: [{ id: "check_move_flag", parameters: { operator: "Not Equal To", flag_value: "sleepusable" } }],
    actions: [
      { id: "skip_turn", parameters: {} },
      { id: "display_badge", parameters: { target: "self", text: "💤 [name] is fast asleep." } }
    ]
  },
  {
    event: { id: "on_before_move", parameters: { priority: 10 } },
    conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "sleepusable" } }],
    actions: [{ id: "display_badge", parameters: { target: "self", text: "💤 [name] is fast asleep, but can still use this move!" } }]
  }
];

const taunt: Rule[] = [
  {
    event: { id: "on_before_move", parameters: { priority: 5, disable_move: true } },
    conditions: [{ id: "check_move_category", parameters: { operator: "Equal To", value: "status" } }],
    actions: [
      { id: "skip_turn", parameters: {} },
      { id: "display_badge", parameters: { target: "self", text: "😤 [name] can't use a status move after the taunt!" } }
    ]
  }
];

const flinch: Rule[] = [
  // PS data/conditions.ts flinch.onBeforeMove (priority 8): this.add('cant', pokemon, 'flinch'); this.runEvent('Flinch'); return false
  {
    event: { id: "on_before_move", parameters: { priority: 8 } },
    conditions: [],
    actions: [
      { id: "skip_turn", parameters: {} },
      { id: "display_badge", parameters: { target: "self", text: "😖 [name] flinched and couldn't move!" } }
    ]
  }
];

/**
 * A Protect variant's protection (a status named '<Move> Protected'; statusId 'protect', so it lasts the turn). PS
 * data/moves.ts <move>.condition.onTryHit: `lets_status_moves_through` = Status moves aren't stopped (King's Shield,
 * Obstruct, Silk Trap, Burning Bulwark); a stopped move that makes contact (checkMoveMakesContact: Protective Pads
 * count) runs the `on_protect_hit` actions, with the attacker as the target.
 */
const protectVariant = (statusThrough: boolean, punish: Rule['actions']): Rule[] => [
  ...(statusThrough ? [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "lets_status_moves_through", parameters: {} }] }] : []),
  { event: { id: "on_protect_hit", parameters: {} }, conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "contact" } }], actions: punish }
];

/**
 * Status rules by name. Burn, poison, bad poison, paralysis and infatuation are keyed by their PS id (brn, psn, tox, par,
 * attract); read them through `statusRules` (rules/ruleHelpers.ts), which tries the lowercased name first (homebrew
 * conditions are registered that way) and then the PS id, so every spelling ('Burned', 'burn') finds them.
 */
export const StatusMechanics: Record<string, Rule[]> = campaignRegistry({
  // PS data/moves.ts focusenergy.condition.onModifyCritRatio: critRatio + 2; dragoncheer: + 2 for a Dragon type, else + 1
  // (PS reads the type when it starts; here, live). copied_with_boosts: Psych Up / Transform / Costar take them along
  // with the stat changes (PS transformInto, psychup.onHit, costar.onStart); laserfocus too
  "focus energy": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "boost_critical_stage", parameters: { stages: 2 } }, { id: "copied_with_boosts", parameters: {} }] }
  ],
  "dragon cheer": [true, false].map(dragon => ({
    event: { id: "passive", parameters: {} },
    conditions: [{ id: "check_type", parameters: { target: "self", operator: dragon ? "Equal To" : "Not Equal To", type_value: "dragon" } }],
    actions: [{ id: "boost_critical_stage", parameters: { stages: dragon ? 2 : 1 } }, { id: "copied_with_boosts", parameters: {} }]
  })),
  "laser focus": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "copied_with_boosts", parameters: {} }] }],
  // PS spikyshield: this.damage(source.baseMaxhp / 8, source, target); banefulbunker / burningbulwark:
  // source.trySetStatus('psn' / 'brn', target); kingsshield / silktrap / obstruct: this.boost({atk: -1} / {spe: -1} /
  // {def: -2}, source, target)
  "spiky shield protected": protectVariant(false, [{ id: "deal_damage", parameters: { target: "target", damage_type: "Percent Max HP", amount: "1/8", log_text: "💥 [name] was hurt by Spiky Shield! (-[amount] HP)" } }]),
  "baneful bunker protected": protectVariant(false, [{ id: "apply_status", parameters: { target: "target", status_name: "Poisoned", log_text: "🤮 [name] was poisoned by Baneful Bunker!" } }]),
  "burning bulwark protected": protectVariant(true, [{ id: "apply_status", parameters: { target: "target", status_name: "Burned", log_text: "🔥 [name] was burned by Burning Bulwark!" } }]),
  "king's shield protected": protectVariant(true, [{ id: "modify_stat", parameters: { target: "target", stat: "Attack", stages: -1, log_text: "📉 [name]'s Attack fell from King's Shield!" } }]),
  "silk trap protected": protectVariant(true, [{ id: "modify_stat", parameters: { target: "target", stat: "Speed", stages: -1, log_text: "📉 [name]'s Speed fell from Silk Trap!" } }]),
  "obstruct protected": protectVariant(true, [{ id: "modify_stat", parameters: { target: "target", stat: "Defense", stages: -2, log_text: "📉 [name]'s Defense fell harshly from Obstruct!" } }]),
  // PS data/moves.ts minimize.condition: onSourceModifyDamage chainModify(2) and onAccuracy true for flags.minimize
  // moves (Stomp, Body Slam, Heavy Slam, Dragon Rush...)
  "minimize": [
    { event: { id: "passive", parameters: { owner: "Target" } }, conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "minimize" } }], actions: [
      { id: "multiply_damage", parameters: { multiplier: 2, step: "Damage" } },
      { id: "always_hit", parameters: {} }
    ] }
  ],
  // PS data/moves.ts glaiverush.condition: until the user's next move, every move hits it (onAccuracy true) for double
  // damage (onSourceModifyDamage chainModify(2)); onBeforeMove removes it (TurnResolver)
  "glaive rush": [
    { event: { id: "passive", parameters: { owner: "Target" } }, conditions: [], actions: [
      { id: "multiply_damage", parameters: { multiplier: 2, step: "Damage" } },
      { id: "always_hit", parameters: {} }
    ] }
  ],
  // PS data/moves.ts followme / ragepowder condition.onFoeRedirectTarget: the foes' single-target moves go to the
  // holder; Rage Powder only for attackers that powder can affect (runStatusImmunity('powder'))
  "follow me": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "redirect_moves", parameters: {} }] }],
  "rage powder": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "redirect_moves", parameters: { powder: true } }] }],
  // PS data/moves.ts imprison.condition.onFoeBeforeMove: a foe can't use a move the holder also knows (not Struggle)
  "imprison": [{ event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "imprison_moves", parameters: {} }] }],
  // PS data/moves.ts uproar.condition: onLockMove 'uproar' (locks_move) and onAnySetStatus: nobody falls asleep while it
  // lasts, the holder included (block_status_field; Rest and Yawn's sleep fail too)
  "uproar": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "locks_move", parameters: {} }] },
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "block_status_field", parameters: { status: "sleep", log_text: "😠 [name] can't fall asleep in the uproar!" } }] }
  ],
  // PS data/moves.ts helpinghand.condition.onBasePower: chainModify([6144, 4096])
  "helping hand": [
    { event: { id: "passive", parameters: { owner: "Attacker" } }, conditions: [], actions: [{ id: "multiply_base_power", parameters: { multiplier: "6144/4096" } }] }
  ],
  "flinched": flinch,
  "flinch": flinch,
  "brn": [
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
  "psn": [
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
  // PS data/conditions.ts tox.onResidual (order 9): stage++ (to 15), damage(clampIntRange(baseMaxhp / 16, 1) * stage);
  // onSwitchIn: stage = 0 (turns_active, reset by handleEntryFieldResolution)
  "tox": [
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
          parameters: { target: "self", damage_type: "Flat HP", amount: "max(1, floor([user.max_hp] / 16)) * min([status.turns_active], 15)" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "max(1, floor([user.max_hp] / 16)) * min([status.turns_active], 15)", text: "💀 [name] takes heavy damage from poison! (-[amount] HP)" }
        }
      ]
    }
  ],
  "asleep": sleep,
  "sleep": sleep,
  "frozen": freeze,
  "freeze": freeze,
  "attract": [
    {
      event: { id: "on_before_move", parameters: { priority: 2 } },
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
  "par": [
    {
      event: { id: "on_before_move", parameters: { priority: 1 } },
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
  "confused": confusion,
  "confusion": confusion,
  // PS data/moves.ts leechseed.condition.onResidual (order 8): damage(baseMaxhp / 8), heal the Pokémon in the seeder's place
  "leech seed": [
    {
      event: { id: "on_turn_end", parameters: { residual_order: 8 } },
      conditions: [],
      actions: [{ id: "leech_hp", parameters: { amount: "1/8" } }]
    }
  ],
  // PS data/conditions.ts partiallytrapped: onResidual (order 13) damage(baseMaxhp / boundDivisor); onTrapPokemon
  "partially trapped": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "prevents_switch", parameters: {} }] },
    {
      event: { id: "on_turn_end", parameters: { residual_order: 13 } },
      conditions: [],
      actions: [{ id: "deal_damage", parameters: { target: "self", damage_type: "Flat HP", amount: "max(1, floor([user.max_hp] / [status.divisor]))", log_text: "🌀 [name] is hurt by the binding! (-[amount] HP)" } }]
    }
  ],
  // PS data/moves.ts taunt.condition.onBeforeMove (priority 5): Status moves fail
  "taunt": taunt,
  "taunted": taunt,
  // PS data/moves.ts substitute.condition.onTryPrimaryHit: `if (target === source || move.flags['bypasssub'] ||
  // move.infiltrates) return;` (sound moves, Infiltrator)
  "substitute": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        {
          id: "check_is_attacker",
          parameters: { operator: "Not Equal To" }
        },
        { id: "check_move_flag", parameters: { flag_value: "bypasssub", operator: "Not Equal To" } },
        { id: "check_dynamic_property", parameters: { target: "attacker", property_name: "infiltrates", operator: "Not Equal To" } }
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
  // PS moves.ts magiccoat.condition.onTryHit / onAllyTryHitSide: bounces reflectable moves like Magic Bounce (a move
  // condition, so Mold Breaker doesn't stop it)
  "magic coat": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "bounce_reflectable", parameters: {} }] }
  ],
  // PS moves.ts embargo.condition / sim/pokemon.ts ignoringItem: the holder's item does nothing for 5 turns
  // PS data/conditions.ts trapped.onTrapPokemon: can't switch (Ghost types are immune; Shed Shell gets out)
  // PS data/conditions.ts commanding: onInvulnerability false (engine: isCombatantSemiInvulnerable), onBeforeTurn
  // cancelAction, onDragOut / onTrapPokemon; commanded: onDragOut / onTrapPokemon
  "commanding": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "prevents_switch", parameters: {} }] },
    { event: { id: "on_before_move", parameters: { priority: 8 } }, conditions: [], actions: [
      { id: "skip_turn", parameters: {} },
      { id: "display_badge", parameters: { target: "self", text: "🫡 [name] is commanding from inside its ally!" } }
    ] }
  ],
  "commanded": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "prevents_switch", parameters: {} }] }
  ],
  "trapped": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "prevents_switch", parameters: {} }] }
  ],
  // PS data/moves.ts octolock.condition: onTrapPokemon, onResidual (order 14) boost({ def: -1, spd: -1 })
  "octolock": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "prevents_switch", parameters: {} }] },
    {
      event: { id: "on_turn_end", parameters: { residual_order: 14 } },
      conditions: [],
      actions: [
        { id: "modify_stat", parameters: { target: "self", stat: "Defense", stages: -1 } },
        { id: "modify_stat", parameters: { target: "self", stat: "Special Defense", stages: -1 } }
      ]
    }
  ],
  // PS moves.ts smackdown: groundedness (sim/pokemon.ts isGrounded: `if ('smackdown' in this.volatiles) return true`)
  "smack down": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "is_grounded", parameters: {} }] }
  ],
  // PS data/moves.ts healblock.condition: onBeforeMove (priority 6) heal-flag moves can't be used; onTryHeal: no healing
  "heal block": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "block_healing", parameters: {} }] },
    { event: { id: "on_before_move", parameters: { priority: 6, disable_move: true } }, conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "heal" } }], actions: [
      { id: "skip_turn", parameters: {} },
      { id: "display_badge", parameters: { target: "self", text: "🚫 [name] can't use a healing move because of Heal Block!" } }
    ] }
  ],
  // PS data/moves.ts magnetrise.condition.onImmunity: `if (type === 'Ground') return false` (5 turns)
  "magnet rise": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "levitate_ground_immune", parameters: {} }] }
  ],
  // PS data/moves.ts aquaring.condition.onResidual (order 6): heal(baseMaxhp / 16); Big Root boosts it (bigroot.onTryHeal)
  "aqua ring": [
    { event: { id: "on_turn_end", parameters: { residual_order: 6 } }, conditions: [], actions: [
      { id: "restore_hp", parameters: { target: "self", amount: "1/16", drain_heal: true, log_text: "💧 A veil of water restored [name]'s HP! (+[amount] HP)" } }
    ] }
  ],
  // PS data/moves.ts ingrain.condition: onResidual (order 7) heal(baseMaxhp / 16), onTrapPokemon, onDragOut null;
  // sim/pokemon.ts isGrounded: `'ingrain' in this.volatiles`
  "ingrain": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [
      { id: "prevents_switch", parameters: {} }, { id: "is_grounded", parameters: {} }, { id: "block_forced_switch", parameters: {} }
    ] },
    { event: { id: "on_turn_end", parameters: { residual_order: 7 } }, conditions: [], actions: [
      { id: "restore_hp", parameters: { target: "self", amount: "1/16", drain_heal: true, log_text: "🌱 [name] absorbed nutrients with its roots! (+[amount] HP)" } }
    ] }
  ],
  // PS data/moves.ts endure.condition.onDamage: a move that would KO leaves the user at 1 HP (duration 1)
  "endure": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "survive_fatal_hit", parameters: { target: "self", consume: "false" } }] }
  ],
  // PS data/moves.ts beakblast.condition.onHit: a contact move on the holder burns its user (trySetStatus)
  "beak blast": [
    { event: { id: "on_attack_hit", parameters: { owner: "Target" } }, conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "contact" } }],
      actions: [{ id: "apply_status", parameters: { target: "attacker", status_name: "Burned", chance: 100, is_secondary: false } }] }
  ],
  // PS data/moves.ts charge.condition.onBasePower: Electric moves chainModify(2) (it ends after an Electric move other
  // than Charge: TurnMoveExecutor); Electromorphosis / Wind Power give it too
  "charged": [
    { event: { id: "passive", parameters: { owner: "Attacker" } }, conditions: [{ id: "check_move_type", parameters: { operator: "Equal To", value: "Electric" } }],
      actions: [{ id: "multiply_base_power", parameters: { multiplier: 2 } }] }
  ],
  // PS data/items.ts micleberry.condition.onSourceAccuracy: chainModify([4915, 4096]) on the holder's next move
  "micle berry": [
    { event: { id: "passive", parameters: { owner: "Attacker" } }, conditions: [], actions: [{ id: "modify_accuracy", parameters: { multiplier: "4915/4096" } }] }
  ],
  // PS data/moves.ts tarshot.condition.onEffectiveness: Fire moves are twice as effective on the holder (typeMod + 1)
  "tar shot": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "extra_weakness", parameters: { move_type: "Fire" } }] }
  ],
  // PS data/moves.ts throatchop.condition.onBeforeMove (priority 6): sound moves can't be used
  "throat chop": [
    { event: { id: "on_before_move", parameters: { priority: 6, disable_move: true } }, conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "sound" } }], actions: [
      { id: "skip_turn", parameters: {} },
      { id: "display_badge", parameters: { target: "self", text: "🤐 [name] can't use sound moves after Throat Chop!" } }
    ] }
  ],
  // PS data/moves.ts syrupbomb.condition.onResidual (order 14): boost({ spe: -1 })
  "syrup bomb": [
    { event: { id: "on_turn_end", parameters: {} }, conditions: [], actions: [{ id: "modify_stat", parameters: { target: "self", stat: "Speed", stages: -1 } }] }
  ],
  // PS data/moves.ts saltcure.condition.onResidual (order 13): baseMaxhp / 4 for Water / Steel, else / 8
  "salt cure": [
    { event: { id: "on_turn_end", parameters: {} }, conditions: [{ id: "check_type", parameters: { target: "self", operator: "Equal To", type_value: "Water" } }],
      actions: [{ id: "deal_damage", parameters: { target: "self", damage_type: "Flat HP", amount: "1/4", log_text: "🧂 [name] is hurt by Salt Cure! (-[amount] HP)" } }] },
    { event: { id: "on_turn_end", parameters: {} }, conditions: [{ id: "check_type", parameters: { target: "self", operator: "Equal To", type_value: "Steel" } }, { id: "check_type", parameters: { target: "self", operator: "Not Equal To", type_value: "Water" } }],
      actions: [{ id: "deal_damage", parameters: { target: "self", damage_type: "Flat HP", amount: "1/4", log_text: "🧂 [name] is hurt by Salt Cure! (-[amount] HP)" } }] },
    { event: { id: "on_turn_end", parameters: {} }, conditions: [{ id: "check_type", parameters: { target: "self", operator: "Not Equal To", type_value: "Steel" } }, { id: "check_type", parameters: { target: "self", operator: "Not Equal To", type_value: "Water" } }],
      actions: [{ id: "deal_damage", parameters: { target: "self", damage_type: "Flat HP", amount: "1/8", log_text: "🧂 [name] is hurt by Salt Cure! (-[amount] HP)" } }] }
  ],
  // PS data/moves.ts nightmare.condition.onResidual (order 11): damage(baseMaxhp / 4)
  "nightmare": [
    { event: { id: "on_turn_end", parameters: {} }, conditions: [], actions: [
      { id: "deal_damage", parameters: { target: "self", damage_type: "Flat HP", amount: "1/4", log_text: "😱 [name] is locked in a nightmare! (-[amount] HP)" } }
    ] }
  ],
  // PS moves.ts curse.condition.onResidual (order 12): damage(baseMaxhp / 4)
  "curse": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [],
      actions: [{ id: "deal_damage", parameters: { target: "self", damage_type: "Flat HP", amount: "1/4", log_text: "👻 [name] is afflicted by the curse! (-[amount] HP)" } }]
    }
  ],
  "embargo": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_own_item", parameters: {} }] }
  ],
  "gastro-acid": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_ability", parameters: {} }] }
  ],
  "core-enforcer": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_ability", parameters: {} }] }
  ],
  "ability-suppressed": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_ability", parameters: {} }] }
  ]
});
