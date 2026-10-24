# Showdown parity fix plan

## Audit complete (Oct 2026)

- **Counts** (script over `DOCS/ps-audit/[aim]*.md`, a `- [kind] [sev]` item with no FIXED / WONTFIX sub-line is
  open): high 88/88 FIXED, med 197/197 FIXED, low 160/160 FIXED. Of moves.md Part 3's untagged `- [sev]` lines, none
  is open: the last [low] line got Ally Switch, Uproar and Revival Blessing (the Past Sky Drop, Bide, Pursuit and
  Powder are WONTFIX), and one is WONTFIX (Max moves).
- **Deliberate differences** (SHOWDOWN_REFERENCE.md): the table rolls every chance event (exact %, no dice notation);
  catching is the d20 DC system; multi-hit moves split their hits like Magic Missile; old homebrew moves load as
  Protect-able contact moves.
- **Out-of-scope gimmicks** ("Not in scope without Kendon" below): no general Terastallization, Z-Moves or
  Dynamax / Max moves; only Megas, Primal Reversion, Ultra Burst, the Crowned forms and Ogerpon's / Terapagos's Tera
  forms.
- **Remaining known gaps:**
  - Moves with no handler (`node scripts/list-unhandled-moves.mjs`): none in Gen 9 play. Sky Drop, Bide, Pursuit and
    Powder are Past moves (WONTFIX). Wide Guard / Quick Guard show up there but work (executor protect_side).
    Celebrate, Happy Hour and Splash have no battle effect.
  - The "Known gaps" list in SHOWDOWN_REFERENCE.md (modifier order within a step, Effect Spore's single roll, King's
    Rock as a secondary, spread moves vs Dazzling, Disguise vs confusion, redirection in the preview, Pastel Veil
    timing, side-condition details, Sleep Talk, residual speed ties, Protosynthesis timing, Mold Breaker vs Clear
    Amulet).
  - `npm run check:ps-data`: 16 PS / PokéAPI disagreements, all PokéAPI gaps PS overrides (Take Heart PP uses
    PokéAPI's 10).
  - PARTLY lines left under FIXED findings in the audit files are history; the FIXED line is the current state.


**Source:** the PS audit files in this folder: abilities-a-l.md, abilities-m-z.md, items-status-field.md, moves.md. Together they hold 466 findings (88 high), plus 188 Gen 9 moves and 86 held items with no mechanics.

**Strategy:** fix shared ROOT CAUSES first, because each one clears dozens of findings. Then do per-entry highs, then mediums, then missing entries. Each wave is one agent working on main. Waves run in order, because they all touch the engine core.

Every fix follows DOCS/SHOWDOWN_REFERENCE.md:
- read the PS entry, then cite it in the commit and the test;
- write tests with hand-derived numbers;
- homebrew must get the same behaviour through data;
- PS randomness becomes `rollFor`.

When a wave fixes a finding, append `FIXED <commit>` under that finding in the audit file. The audit files are the living checklist.

## Wave 1: move data comes from Showdown (moves.md part 2 and 3; many ability findings depend on it)
Root cause: PokéAPI has no move flags, priority is dropped at load (pokeApi.ts ~78-91), self stat changes are applied to the target (meta.category is ignored), recoil is read as flat HP, there is no crit ratio or willCrit, no spread modifier, and the translator skips MoveMechanics rules instead of merging them.
- Add a small build script (scripts/) that reads ~/Projects/reference/pokemon-showdown/data/moves.ts and writes src/engine/data/psMoves.json with ONLY the mechanics fields per move id: priority, flags, critRatio, willCrit, multihit, recoil, drain, struckByContact/contact, target, self/selfBoost, secondary/secondaries (chance, status, volatileStatus, boosts, self), ignoreImmunity, breaksProtect, and the like. Commit the JSON, so the app has no runtime dependency on the clone. Re-run the script when PS updates.
- Move loading: PS data is the source of truth for mechanics fields. PokéAPI stays for names, text and anything PS lacks. Custom homebrew moves keep their own fields.
- moveGroups.json groups become derived from PS flags where PS has a flag (contact, punch, bite, slicing, sound, powder, bullet, pulse, wind, dance, protect, mirror, ...). Remove the hand lists PS already covers.
- Fix the following, citing PS:
  - self vs target stat changes and secondaries;
  - recoil and drain as a fraction of damage dealt (PS rounding);
  - crit stages (PS critMult [0,24,8,2,1]) incl. critRatio, willCrit, Focus Energy and crit items;
  - the 0.75 spread modifier;
  - merging the translator's rules with MoveMechanics rules;
  - once-per-move vs per-hit for on-hit effects;
  - Protect: status moves and the protect flag (moves without it bypass); King's Shield, Obstruct, Silk Trap and Burning Bulwark only punish/block per PS.
- Ability findings that only needed flags or priority (Iron Fist, Strong Jaw, Sharpness, Mega Launcher, Reckless, Sheer Force, Prankster incl. the Dark immunity, Armor Tail, Dazzling, Queenly Majesty, Triage, Gale Wings, Rough Skin/Static contact) should mostly start working. Verify each, and mark it in the audit file.

## Wave 2: scoping, switch-in and field duration
- **Damage and stat modifier rules hit the wrong side** (Thick Fat, Filter, Fluffy, Blaze/Overgrow/Torrent/Swarm, Aerilate/Galvanize/Pixilate, Wonder Guard, Dry Skin; plus the known bystander Charcoal/resist-berry gap). Give damage-modifier events PS owner semantics: onBasePower/onModifyAtk/onModifySpA = the attacker's own; onSourceModifyDamage/onModifyDef/onSourceModifyAtk = the target's; onAllyX/onAnyX explicit. Fix this at the root, like the on-hit fix.
- **Switch-in abilities must fire** for the Pokémon that start the battle and for replacements after a faint (Intimidate, Download, weather setters, Frisk, Imposter...).
- **Field duration:**
  - weather, terrain and rooms get turn counters (5 turns, 8 with the extender items/rocks);
  - setters fire on switch-in, not every turn start;
  - weather wars follow PS;
  - extreme weathers persist while the holder is on the field.
- **Status aliases** in one place (burn/burned, freeze/frozen, poison/badly poisoned, attract/infatuated, disable/disabled).
- **Ally immunities protect only the holder** (CombatantProperties ~1518-1555), except true ally effects (Aroma Veil, Flower Veil, Sweet Veil, Pastel Veil per PS).
- Absorb abilities (Motor Drive, Sap Sipper, Storm Drain, Lightning Rod, Flash Fire's boost) must give their boost: passive stat-change rules never run.
- Mold Breaker family: implement the PS `breakable` flag on abilities (generate it from PS data/abilities.ts flags.breakable into the same JSON approach, or a list in data), and make Mold Breaker/Teravolt/Turboblaze ignore breakable abilities.

## Wave 3: statuses and volatiles (items-status-field.md)
- Flinch as a volatile that blocks this turn's move and is not a major status.
- Sleep as a 1–3 turn counter set on infliction (the DM rolls it).
- Confusion as a 2–5 turn counter (the DM rolls it).
- Toxic: bad poison with an escalating counter.
- Leech Seed, binding/trapping moves (Bind, Wrap, Fire Spin, Whirlpool, Infestation, ...) and Taunt as conditions.
- Stealth Rock damage by type effectiveness (1/32–1/2) and its move actually setting the hazard.
- Spikes/Toxic Spikes layers; Poison types absorb Toxic Spikes; Heavy-Duty Boots.
- Defog/hazard-move side fixes.
- Psychic Terrain priority block.
- End-of-turn order per PS residual order.

## Wave 4: per-entry HIGH findings still open after waves 1–3
Work through each audit file's remaining `high` entries, e.g.:
- Sturdy (full HP only, single hit)
- Intimidate blockers and Guard Dog
- Levitate Ground immunity for non-Flying
- Flash Fire boost
- Protosynthesis/Quark Drive
- Poison Heal
- Orichalcum Pulse/Hadron Engine stat boosts
- Life Orb 1.3x
- Pixilate 1.2x
- Magic Bounce, Skill Link, Supreme Overlord
- the broken moves (Silk Trap, Defog, Tera Blast, Final Gambit, Toxic/Poison Fang)
- Rawst/Aspear (via aliases)
- the Adamant/Lustrous Orb grouping bug

## Wave 5: MED findings, then about 65 "badge-only" abilities
Wire the badge-only abilities to existing engine properties where the engine supports them. Otherwise implement them per PS.

**Open MED findings by shared root cause** (after Wave 4: 126 open + 11 PARTLY; largest groups first):
1. **Badge-only abilities** (~40 MED; 76 entries have only a `display_badge` rule):
   - (a) an engine property/action already exists: Mimicry (type_changes_with_terrain), Parental Bond (multi_hit_parental_bond), Perish Body, Pickpocket (pickpocket_steal), Wimp Out (emergency_exit_active), Shed Skin (shed_skin_cure, needs a reader), Zen Mode / Schooling / Shields Down (change_form);
   - (b) data rules only: Ice Body, Rain Dish, Solar Power drain, Sand Force, Overcoat, Slow Start, Normalize, Stench, Toxic Chain, Steam Engine, Thermal Exchange, Synchronize, Unburden, Rattled / Own Tempo vs Intimidate;
   - (c) need a small engine hook: Klutz, Rock Head, Liquid Ooze, Magician, Mummy, Mirror Armor, Opportunist, Pressure, Unseen Fist, Infiltrator, Magnet Pull, Scrappy / Mind's Eye, Quick Feet, Sticky Hold.
2. **Move stubs that need new conditions** (~30, moves.md part 3 + "Other volatile conditions"): Yawn, Curse, Perish Song, Wish, Aqua Ring / Ingrain, screens / Safeguard / Mist / guards, Gravity, item swaps, ability / type changing moves, Transform, call-a-move moves, variable-power moves, Counter / Mirror Coat, trapping, Body Press, Smack Down, Roost, Endure, Shed Tail, Meteor Beam, Electro Shot, Tidy Up, weather-scaled heals.
3. **Accuracy pipeline** (~10): accuracy/evasion stages combined into one stage, never-miss moves, OHKO level formula, Hustle without the move in context, Unaware vs acc/eva, Zoom Lens, Thunder / Hurricane in weather, multi-accuracy (Triple Axel), 35/35/15/15 hit-count odds.
4. **X6: stat-drop immunities block self-inflicted drops** (7): Clear Body, Full Metal Body, White Smoke, Hyper Cutter, Big Pecks, Keen Eye; Defiant / Gooey foe-caused drops.
5. **X5: check_weather ignores Cloud Nine / Air Lock** (5): Air Lock, Cloud Nine, Chlorophyll, Dry Skin (+ every weather-gated ability).
6. **Items** (~12): species / grouping bugs (Adamant / Lustrous Orb, Soul Dew, Thick Club), berry timing and effects (status berries at onUpdate, pinch-berry confusion, Starf), Safety Goggles weather, Metronome, Quick Claw / Custap, Klutz / Embargo.
7. **"Moves last" / turn queue** (4): Analytic, Zoom Lens, Custap, Quick Claw should read the queue (pending_action), not raw Speed.
8. **Once per battle** (2): Dauntless Shield, Intrepid Sword.
9. **Unnerve / As One** (3): block_item_effect berry is read by the preview only.
10. **Field / weather leftovers** (4): Strong Winds, sun freeze immunity, thaw by Fire / defrost moves, Substitute bypass (sound, Infiltrator).
11. **Single entries** (~12): Battle Bond (Gen 9), Beast Boost actual stats, Commander, Imposter, Ice Face timing, Speed Boost activeTurns, Technician vs variable power, Bulletproof heuristics, Aerilate / Galvanize exceptions, Minus / Plus, Wonder Guard scope, Analytic.

## Wave 6: missing entries
- 188 standard moves needing mechanics (moves.md part 4; the biggest groups are variable-power and other handlers);
- 86 held items;
- 4 Embody Aspect abilities: done with the Ogerpon signature Terastallization (75353e4).

## Wave 6 progress
**DONE (Oct 2026, 40d2c35).** Gaps closed at the end: Throat Chop / Taunt / Heal Block / Disable / Assault Vest grey
moves out in both pickers (ec9cfe6), Liquid Ooze vs Strength Sap and Present's full-HP heal failing (52f5253), Mega
Launcher Heal Pulse (b5890af), Eject Pack on a mid-turn switch-in (40d2c35). The Past moves are out of scope.
Moves (moves.md part 4 groups; "generic" = handled by ShowdownMoveRules from PS fields, no MoveMechanics entry needed):
- [x] Side conditions (Reflect, Light Screen: generic PS_SIDE; Tailwind: MoveMechanics).
- [x] Weather / terrain / rooms: generic PS_FIELD (move.weather / terrain / pseudoWeather). Not re-tested move by move.
- [x] Badly poison; Clanging Scales (FIXED 87557c8).
- [x] Variable base power: 46 / 46 (Beat Up: see git log "Beat Up"; f37b140, 97ce895, 81bdd03, 3da6109: Lash Out, Last Respects, Retaliate; "Echoed Voice" commit: Echoed Voice, Fusion Bolt/Flare, Round incl. its call-forward, the three Pledges with their combinations and sea of fire / rainbow / swamp). Rollout / Ice Ball with Defense Curl: see git log "Outrage".
- [x] Weight changers (Heavy Metal, Light Metal, Float Stone, Autotomize): 3da6109 (getWeight, PS ModifyWeight).
- [x] Fixed / callback damage (Comeuppance = Metal Burst's returned_hit 1.5x): see git log "Comeuppance".
- [x] Crash / max-HP recoil (High Jump Kick, Jump Kick, Axe Kick, Supercell Slam, Steel Beam, Struggle): a84470b, 5ace509.
- [x] Type-changing moves: 778dec7; Tera Starstorm with the Tera gaps (see git log "Tera 60 BP floor").
- [x] Stat-calc overrides (Foul Play, Darkest Lariat, Sacred Sword): e5f15c0.
- [x] Volatile status moves not in PS_VOLATILE: Destiny Bond, Helping Hand (see git log "Destiny Bond"); Defense Curl with Rollout; Follow Me / Rage Powder (+ Stalwart, Propeller Tail, Snipe Shot track_target), Imprison, Minimize, Destiny Bond failing twice in a row (see git log "Follow Me"). Disable / Encore are generic.
- [x] Lock-in self volatiles: Outrage, Thrash, Petal Dance, Raging Fury, Rollout, Ice Ball done (lock_move; see git log "Outrage"). Double Shock (+ Burn Up), Glaive Rush: see git log "Follow Me".
- [x] Shortcuts from the turn-power / lock commits: a waiting Pledge spends PP; a turn lost to paralysis / flinch /
  confusion / sleep ends an Outrage-style lock (confused only on its last turn); the turn preview shows Echoed Voice /
  Fusion / Round boosts (incl. Round's call-forward order) and Follow Me / Rage Powder redirection (see git log
  "Wave 6 shortcuts").
- [x] Special secondaries; misc flags; other onX handlers (see moves.md part 4). Inventory (`node scripts/list-unhandled-moves.mjs`:
  standard Gen 9 PS moves with handler code or misc flags, no non-empty MoveMechanics entry, not named in engine code,
  not covered generically): 71 moves, grouped by mechanic, groups ordered by how many species learn them (PS learnsets).
  Re-run after the Wave 6 move handler commits: 3 left (Celebrate, Happy Hour, Splash have no battle effect):
  - [x] Fail checks / onTry (14): 14 done (see git log "Fail checks"): Snore, Dream Eater, Focus Punch, Sucker Punch,
    Upper Hand, Thunderclap, Poltergeist, Steel Roller, Ice Spinner (terrain removal), Dark Void; Splash (Gravity
    blocks it through its PS `gravity` flag), Celebrate, Happy Hour (no battle effect); Last Resort (see git log "Move
    copying": moves_used, condition check_moves_used).
  - [x] Stat stages / stats (16): 9 done (see git log "Stat stage moves"): Psych Up, Haze, Growth, Clear Smog, Fell
    Stinger, Belly Drum, Topsy-Turvy, Clangorous Soul, Fillet Away; 6 more (see git log "Stat moves 2"): Guard Split,
    Power Split (stored_stats), Magnetic Flux, Photon Geyser, Shell Side Arm, Syrup Bomb; Order Up (see git log "Order Up":
    check_form / check_species `via_status` read the 'Commanded' volatile's source Tatsugiri).
  - [x] Healing / HP (10): 5 done (see git log "HP moves"): Pain Split, False Swipe, Heal Pulse, Take Heart, Sparkling
    Aria; the other 5 (see git log "HP moves 2"): Pollen Puff, Strength Sap, Lunar Blessing, Heal Bell (benched party
    too), Salt Cure. Liquid Ooze vs Strength Sap and Present's heal failing on a full-HP target: see git log "Liquid Ooze".
  - [x] Special secondaries (7): 4 done (see git log "Special secondaries"): Tri Attack, Dire Claw, Burning Jealousy,
    Alluring Voice; Throat Chop, Eerie Spell, Relic Song (see git log "Special secondaries 2"; Spite's empty entry got
    its 4 PP cut too). Throat Chop's sound moves are greyed out in the DM and trainer move pickers (PS onDisableMove; see git log
    "Move pickers": disabledMoveReason, on_before_move `disable_move`; Taunt, Heal Block, Disable, Assault Vest too).
  - [x] Items (4): Incinerate, Bug Bite, Pluck, Recycle (see git log "Item moves").
  - [x] Turn order (3): After You, Quash, Beak Blast (see git log "Turn order moves").
  - [x] Move copying (2): Mimic, Sketch (see git log "Move copying").
  - [x] Types / effectiveness (6): Freeze-Dry, Flying Press, Conversion, Conversion 2, Forest's Curse, Doodle (see git
    log "Type moves").
  - [x] Accuracy / misc (9): 3 done (see git log "Rain storms"): Bleakwind Storm, Sandsear Storm, Wildbolt Storm;
    Moongeist Beam, Sunsteel Strike (move-level Mold Breaker, see git log "Stat moves 2"); Lock-On, Present (see git
    log "Lock-On and Present"); Future Sight, Doom Desire (see git log "Future Sight": move passive `delay_attack`,
    pending hits in `session.field_effects.future_attacks` by slot = index in active_pokemon_ids, which switches and
    drag-outs now keep; landed at residual order 3 by TurnResolver).
Held items:
- [x] Held items with no mechanics. Recount (Oct 2026, PS data/items.ts vs ItemMechanics, PS Past/CAP/Mega/Z excluded):
  36 left before this wave's item commits, 0 now. Done (see git log "held items"): Pixie Plate, Fairy Feather, Adamant
  Crystal, Lustrous Globe, Griseous Orb / Core, the three Ogerpon masks, Normal Gem, Punching Glove, Absorb Bulb, Cell
  Battery, Luminous Moss, Snowball, Weakness Policy, Rocky Helmet, Air Balloon, the four terrain seeds, Room Service,
  Throat Spray, Clear Amulet, Assault Vest; Eject Button and Red Card (see git log "Eject Button"); Eject Pack (see git
  log "Eject Pack"); Eviolite (psPokedex.json `nfe`, condition check_nfe; see git log "Eviolite"); Utility Umbrella
  (see git log "Utility Umbrella"); Ability Shield, Ring Target, Adrenaline Orb (see git log "Ability Shield"); Rusted
  Sword / Shield (Zacian / Zamazenta-Crowned as transformation kind `item`, Iron Head -> Behemoth Blade / Bash; see git
  log "Rusted Sword"). Past-only ids (type Gems but Normal, Memories, Drives, Incenses) are skipped.

## Wave 7 progress
LOW findings (count: `python3` over `DOCS/ps-audit/[aim]*.md`, items `- [...] [low]` with no FIXED / WONTFIX line
under them). At the start: 111 open + 5 PARTLY of 165. Fixed by root-cause group, most player-visible first; every
fix has an official and a homebrew test in `engine/__tests__/Wave7Lows.test.ts`. Re-checked findings that earlier
waves had already fixed are marked FIXED "(already ...)". Deliberate differences / out-of-scope gimmicks are WONTFIX
with the reason.
- [x] Move power / damage modifiers (see git log "Move power modifiers"): Gust / Twister vs Fly, Earthquake vs Dig,
  Surf vs Dive (x2), Solar Beam / Blade in bad weather (x0.5), Misty Explosion on Misty Terrain (x1.5), Charge's
  Charged status (x2 Electric; Electromorphosis too), Hydro Steam in sun (x1.5), Skull Bash's double boost. Already
  fixed before: Geomancy, Psychic Noise, Mind Blown.
- [x] Badge-only abilities with existing hooks (see git log "Badge-only abilities"): Hydration, Leaf Guard, Screen
  Cleaner, Sand Spit, Seed Sower (on_damage_taken now gets the session), Supersweet Syrup, Wind Power, Hospitality.
  Steam Engine was already done.
- [x] Heal rounding (see git log "Heal rounding"): Regenerator and Cheek Pouch heal floor(max HP / 3) (PS heal(baseMaxhp
  / 3)), not floor(max HP x 0.33). Cheek Pouch vs Heal Block: see git log "Cheek Pouch vs Heal Block".
- [x] Form abilities can't be suppressed or copied (see git log "Form abilities can't be suppressed"): Multitype, RKS
  System, Power Construct, Stance Change, Zero to Hero get unsuppressable + cannot_be_copied (PS cantsuppress etc.).
- [x] Re-checked / out of scope: Embody Aspect (FIXED 75353e4 with Ogerpon), Max moves (WONTFIX: no Dynamax).
- [x] KO abilities (Beast Boost, Moxie, Chilling / Grim Neigh, As One): already move-KO only (on_fainting runs from the
  executor's move KO alone); regression test in git log "Berserk and Anger Shell".
- [x] Berserk / Anger Shell (see git log "Berserk and Anger Shell"): deferred `on_hp_drops_below` ability rules (PS
  onAfterMoveSecondary) skip when the move's user suppresses its secondaries (`suppressingSecondaries`, PS
  sim/battle.ts); the holder's healing berries (item on_hp_drops_below rules that restore HP) wait until after the
  check unless the move is multi-hit (PS onTryEatItem).
- [x] Pinch berries (see git log "Pinch berries"): Oran / Sitrus eat at <= 50% (PS hp <= maxhp / 2); the 25% berries
  already used <=.
- [x] Sticky Web vs Defiant / Competitive: already foe-caused (Wave 5 X6, 4d58866); regression test (git log "Sticky Web").
- [x] Stockpile / Spit Up / Swallow and Tar Shot (see git log "Stockpile"): a status can stack (StatusDurations
  `max_layers`, apply_status `max_layers` for homebrew; entry `layers`), formulas read `[user.status.<name>.<field>]`,
  condition `check_status_value`; Tar Shot = volatile with passive `extra_weakness` (x2, not through immunities).
  Known gap: Stockpile takes back one stage per layer even if a layer gave none at +6 (SHOWDOWN_REFERENCE).
- [x] Badge-only abilities 2 (see git log "Badge-only abilities 2"): Stakeout, Rivalry (condition `check_same_gender`),
  Liquid Voice, Stench (derived PS flag `flinch`), Toxic Debris (action `add_hazard`), Wonder Skin (a holder's passive
  `set_accuracy`, read by getHitAccuracy).
- [x] Illusion, Forecast, Hunger Switch (see git log "Illusion, Forecast"): Illusion gets illusion_on_entry (disguise =
  the last healthy party member in the roster); Forecast = on_form_shift change_form with types (turn start / end,
  not the instant the weather changes); Hunger Switch = on_turn_end change_form `toggle`.
- [x] Doubles ally abilities (see git log "Doubles ally abilities"): Power Spot, Receiver / Power of Alchemy (new event
  `on_ally_faint`, broadcast by the executor's addPendingFaint and the residual faint loop), Telepathy, Symbiosis
  (passive `give_item_to_ally`, read by consume_held_item). Stalwart / Propeller Tail were already done (track_target).
- [x] Smaller ones: Cheek Pouch vs Heal Block (git log "Cheek Pouch vs Heal Block"), Wild Charge / Head Charge dead
  recoil_damage data deleted (git log "Wild Charge"), Metal / Quick Powder vs a transformed Ditto and the invented
  rowap-berry-extra / sticky-barb-holder ids deleted (git log "Metal Powder"), Color Change with a type it already has
  (git log "Color Change"). Re-checked as already fixed, with regression tests: Toxic's 15/16 cap, Pixilate's
  noModifyType list, Sand Rush's sandstorm immunity.
Recount after these commits (script over DOCS/ps-audit/[aim]*.md): low 49 open + 4 PARTLY, 111 FIXED, 1 WONTFIX
(high and med: 0 open).
- [x] Second half (git log "Wave 7 LOW", Oct 2026): Forewarn / Anticipation; aura stacking; Mold Breaker gaps (Damp, Ice
  Scales, Mycelium Might); Curious Medicine's scope; residual triggers (Emergency Exit, Bad Dreams vs Comatose, Mental
  Herb, Micle Berry); items (Leppa, resist berries, Sticky Barb, Destiny Knot); volatiles (Nightmare, infatuation);
  Baton Pass / Shed Tail; Power Trick / Shift, Speed Swap; Stuff Cheeks; Water Shuriken; Feint vs Wide / Quick Guard;
  Hyperspace Fury.
- [x] Last 18 + 1 PARTLY (tests in `engine/__tests__/Wave7Lows4.test.ts`):
  - Re-checked as already fixed, with regression tests: Loaded Dice / Skill Link drop multiaccuracy (e97dbdd),
    Population Bomb 4-10 (f96fffd), Dancer's dance flag, Huge Power under Gastro Acid, Quick Feet vs paralysis, hail
    immunities, Spite (c502723).
  - Fixed: trapping abilities (only Shadow Tag exempts its holder); Intimidate vs a Substitute (modify_stat source
    'Counts as Intimidate'); Innards Out vs Magic Guard; Harvest (Berries only, and it now restores the berry actually
    eaten: last_item); Purifying Salt / Shields Down (major statuses + Yawn, not confusion; Misty Terrain keeps its
    confusion block); move heals round (restore_hp Rounding); direct_damage group (Bide, Guardian of Alola, Shadow
    Half out); Costar copies the crit volatiles (copyCritVolatiles); Flower Gift (Cherrim only, the boosted Pokémon's
    effective weather); Protean / Libero (data passive, a real change only, suppressible); Poison Puppeteer (passive
    add_status_on_inflict); Pickup (passive pickup_active, residual 28.2, used_item_this_turn); Power Construct (end
    of turn only; PS updateMaxHp in applyFormChange for every form with a new base HP, Zygarde-Complete in
    psPokedex.json); Acupressure (boost_random_stat include_accuracy_evasion).
  - The three SHOWDOWN_REFERENCE known gaps closed: Stockpile takes back only the stages its layers gave
    (StatusDurations / apply_status `layer_boosts`, entry `boosted`); Forecast changes on the weather change and on
    entry (on_weather_change, on_enter_field); Symbiosis after any used-up item (`itemUsedUp`: Power Herb, Focus Sash,
    Eject Button / Red Card / Eject Pack, Mirror Herb, Custap, Teatime, Fling, consume_held_item).
  - list-unhandled-moves.mjs counted empty MoveMechanics stubs as handled; fixed, it now lists Uproar, Ally Switch
    and Revival Blessing.
Recount at the end (script over DOCS/ps-audit/[aim]*.md, `- [..] [sev]` items): high 88 FIXED, med 197 FIXED, low 160
FIXED, 0 open. The untagged `- [low]` lines of moves.md Part 3: 2 FIXED (Acupressure, Spite), 1 WONTFIX (Max moves),
1 open (Ally Switch, Sky Drop, Bide, Uproar, Pursuit, Powder, Revival Blessing), since closed: Ally Switch, Uproar and
Revival Blessing done (git log), the four Past moves WONTFIX.

## Not in scope without Kendon

- Parked idea (Kendon, 2026-10-23): per-campaign "Battle mechanics" switches that also give gimmick items their own bag pocket. See DOCS/homebrew/TARGET.md, "Deferred: battle-mechanic switches and gimmick pockets".
Kendon's decisions (Oct 2026):
- **Megas: YES, like the games.**
  - Each trainer gets one Mega Evolution per battle.
  - The Pokémon must hold its own Mega Stone (PS items.ts `megaStone` / `megaEvolves`).
  - The trainer must hold a Key Stone: a trainer inventory item the DM grants.
  - Mega Evolving happens at the start of the turn, before moves, per PS. The new form's stats, types, ability and weight come from PS pokedex data.
  - Primal Reversion (Kyogre/Groudon with their orbs) and Rayquaza (Dragon Ascent, no stone) follow PS too.
  - DONE (engine/transformations.ts, data/psPokedex.json): queued FIGHT action `transform: true` (toggle on the DM
    combat card and the trainer battle panel); `session.transformations_used` per trainer; Key Stone = trainer
    inventory `key-stone` (or a Mega Ring / Bracelet...); Mega Stones / orbs can't be Knocked Off / Tricked from their
    species. A homebrew species lists its own `transformations` (Bestiary step 5).
- **Terastallization: NOT as a general mechanic.**
  - Keep only what the Pokémon whose whole gimmick depends on it need: Ogerpon (masks, Embody Aspect, Ogerpon's Tera forms) and Terapagos (Tera Shift / Tera Shell / Teraform Zero / Stellar form / Tera Starstorm).
  - Implement those as species-specific data (form changes and abilities), with no general Tera button.
  - DONE as signature transformations (engine/transformations.ts, the same queued-action toggle, once per trainer per
    battle, offered only to that species): Ogerpon -> its mask's Tera form (pure mask type, Tera STAB 2x, Embody
    Aspect boost on every start), Terapagos (Tera Shift on entry -> Terastal; Tera Shell; Terastallize -> Stellar,
    Teraform Zero clears weather and terrain; Tera Starstorm Stellar), Tera Blast takes the Tera type.
    Since the "Tera 60 BP floor" commit: the 60 BP floor, Tera Blast / Tera Starstorm turning physical, Stellar Tera
    Blast's 100 BP and drops, Tera Starstorm hitting both foes. Not modelled: Stellar being super effective on a
    Terastallized target (no general Tera).
- **Z-moves and Dynamax/Gigantamax: NOT as general mechanics.**
  - Include only a species whose whole gimmick depends on one.
  - By that rule: Necrozma's Ultra Burst (Ultranecrozium Z) is a form change that qualifies.
  - No Pokémon's whole gimmick is Dynamax; Eternamax isn't usable in battle. So Dynamax/G-Max is out.
  - Tera Blast stays a normal Normal-type move unless an Ogerpon or Terapagos form applies.
- **The catch system is deliberately d20** (see SHOWDOWN_REFERENCE.md).
