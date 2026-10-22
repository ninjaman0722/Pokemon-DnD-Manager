# Homebrew coverage matrix (Oct 22, 2026, at `9492480`)

Companion to [HOMEBREW_MAP.md](HOMEBREW_MAP.md); the gaps it shows are ranked in [GAPS.md](GAPS.md).

How the test columns were filled:
- **Official test**: a test that drives the official entry through the engine.
- **Homebrew test**: a test that drives a DM-built copy, or the homebrew load path.

Both were found by grepping `src/**/__tests__` for the capability ids, the field names and `homebrew` / `custom` in test
names. Paths are relative to `src/`, and `:N` is the line of the `it(`. "editor only" means a forge test checks the saved
document, not the engine. **none** means no test was found.

Two caveats apply to almost every "homebrew test" cell:
1. Most homebrew engine tests put rules straight into a registry or onto a combatant (`custom_held_item`, `custom_ability`,
   `TrainerSkillMechanics['rallying-cry']`). They never go through the Firestore document → `useHomebrewSync` /
   `useCustomAbilities` → `buildCombatants` chain that production uses. Two production key-shape bugs pass every one of
   these tests (GAPS 1 and 2).
2. `useHomebrewSync.test.ts` checks the registries, but no test checks that the engine finds a synced entry under the key a
   Pokémon instance really carries.

## Entity × capability

| Entity | Capability | Editor exposes | Engine reads | Official test | Homebrew test |
|---|---|---|---|---|---|
| Species | types | y (`Step1Identity.tsx:44-49`) | y (instance `types`) | `engine/__tests__/TypeDictionary.test.ts` | none (a custom type is tested via the registry, `CampaignHomebrewIntegration.test.ts:30`, not on a species) |
| Species | base stats | y (`Step3Stats.tsx`) | y (`calcHp` at creation, `pokemon.ts:190`) | `engine/__tests__/DamageCalculator.test.ts` | editor only: `pages/homebrew/__tests__/PokemonEditor.test.tsx:37` |
| Species | abilities list → `ability_id` | y (`Step4Learnset.tsx:72`) | y (`pokemon.ts:192`, `battleSetup.ts:131`) | n/a | none (no test of the `useCustomAbilities` → `buildCombatants` match) |
| Species | learnset (levelUp / machine / egg / tutor) | y (`Step4Learnset.tsx`) | y, outside battle (`pokemon.ts:362`) | none | editor only: `PokemonEditor.test.tsx` |
| Species | evolutions + conditions | y (`Step5Evolution.tsx:52-93`) | y, outside battle (`evolution.ts:132-142, :371`) | `components/organisms/modals/__tests__/EvolutionWizardModal.test.tsx` (mocked) | none |
| Species | pre_evolution | y (`Step5Evolution.tsx:121`) | y (`evolution.ts:315`) | n/a | none |
| Species | special transformations (mega / primal / signature / item) | y (`Step5Evolution.tsx:289-320`) | y (`transformations.ts:55-58`) | `engine/__tests__/MegaEvolution.test.ts`, `SignatureTransformations.test.ts` | `MegaEvolution.test.ts:88, :125, :142`; `SignatureTransformations.test.ts:116, :122`; `Wave6HeldItems.test.ts:241` |
| Species | tags (check_species_tag) | y (`Step1Identity.tsx:19-35`) | y (`pokedex.ts:55`) | `engine/__tests__/Catching.test.ts:12` | `Catching.test.ts:142`; `utils/__tests__/pokeApi.test.ts:177` |
| Species | nfe (derived from evolutions) | implicit | y (`pokedex.ts:49`, `pokemon.ts:233`) | `Wave6HeldItems.test.ts` (Eviolite) | `Wave6HeldItems.test.ts:139` |
| Species | weight / height | y (`Step2Biology.tsx:111-124`) | y, weight (`pokemon.ts:230`) | `engine/__tests__/Weight.test.ts` | none |
| Species | catch rate | y (`Step2Biology.tsx:188`) | **n**: not copied to the instance; `CatchAssistantModal.tsx:68` falls back to `catch_dc_base` | `Catching.test.ts` | none |
| Species | tabletop grid speeds, size class | y | n (tabletop only) | n/a | n/a |
| Species | `forms[]` | **n** (default `[]`, `PokemonEditor.tsx:171`; no step edits it) | n | n/a | n/a |
| Ability | rules (all events) | y (`AbilityForge.tsx:163`) | y (`triggers.ts:37`) | `engine/__tests__/Abilities*.test.ts`, `Wave4Abilities.test.ts`… | `homebrewParity.test.ts:314-357` (one rule path), `HomebrewProperties.test.ts` |
| Ability | battle-log overrides (`custom_logs`) | y (`AbilityForge.tsx:222-247`) | y | n/a | `HomebrewProperties.test.ts:763-845` |
| Ability | breakable / `mold_breaker_immune` | via a rule | y (`isBreakableAbility`) | `MoldBreaker.test.ts` | `homebrewParity.test.ts:139` |
| Ability | description text | y (`description`) | **n**: `fetchAbilityData` returns `effect_text` (`pokemon.ts:17`), which the forge never writes | n/a | none |
| Move | type / category / power / accuracy / PP | y (`MoveForge.tsx:230-293`) | y (`moves.ts:39-44`) | `ShowdownMoveData.test.ts` | `utils/__tests__/pokeApi.test.ts:136`; about 38 engine files build `custom: true` moves |
| Move | custom type | **n**: the type list is the 18 official types plus a fake "Cosmic (Example)" (`MoveForge.tsx:236-239`) | y | n/a | none |
| Move | priority | y | y | `turnOrder.test.ts` | `homebrewParity.test.ts:116` |
| Move | flags (27 incl. moveGroups) | y (`MoveForge.tsx:74-101`) | y (`moveHasFlag`) | `ShowdownMoveData.test.ts` | `homebrewParity.test.ts:467`; 28 files use custom flags |
| Move | critRatio / willCrit / breaksProtect / stallingMove / Protect preset | y (`:327-357`) | y | `homebrewParity.test.ts:435` | `homebrewParity.test.ts:435-466`; editor `MoveForge.test.tsx:62` |
| Move | rules (on_attack_hit / on_after_move / on_try_hit / passive) | y (`:425`) | y (`RuleEvaluator.ts:458`, `hitSteps.ts:399`, `damageModifiers.ts:323`) | `MoveMechanics.test.ts`, `ShowdownMoveRules.test.ts` | `CampaignHomebrewIntegration.test.ts:134`; homebrewParity 3.3/3.8 blocks |
| Move | target (spread / self / ally / field) | **n** (homebrew moves get `'selected-pokemon'`, `moves.ts:48`) | y (`getTargetOptions`) | `ShowdownMoveData.test.ts` | none |
| Move | tabletop range / AoE | y (`:361-422`) | only `range_type: 'self'` (`priorityCrit.ts:66`) | n/a | none |
| Move | synced into `MoveMechanics` as well as `moves_details` | n/a | **double-read** for one-word names (GAPS 2) | n/a | none |
| Held item | rules | y (`ItemForge.tsx:189`) | y (`triggers.ts:69`), **only when the name is one word** (GAPS 1) | `HeldItems.test.ts`, `HeldItemsBacklog.test.ts`, `Wave6HeldItems.test.ts` | `Wave6HeldItems.test.ts:85-304` (through `custom_held_item`, which production never sets) |
| Bag item | on_bag_use (incl. `chosen_move`, revive) | y | y (`bagItems.ts:18-78`) | `BagItems.test.ts:61` | `BagItems.test.ts:134, :144`; `components/organisms/battle/__tests__/BagPanel.test.tsx` |
| Bag item | offered on the player's page | n/a | **n**: `TrainerActionTabs.tsx:157` reads `ItemMechanics`, which only the DM page syncs | n/a | none |
| Poké Ball | on_catch_attempt (multiplier / auto / modifier / situations) | y (`BallCatchFields.tsx`, rule builder) | y (`catching.ts:24-75`) | `Catching.test.ts:12` | `Catching.test.ts:44, :142`; editor `ItemForge.test.tsx:24` |
| Item | category / pocket, sprite, text | y | UI only | n/a | editor `ItemForge.test.tsx:35` |
| Item | "Static math modifiers" (`modifiers.stat_target/multiplier`) | y (`ItemForge.tsx:161-187`) | **n** (no reader) | n/a | none |
| Item | Mega Stone (via the species transformation's `item`) | indirect | y (`transformations.ts:137-145`) | `MegaEvolution.test.ts` | `MegaEvolution.test.ts:142` |
| Item | Fling power, berry flag, cannot-be-removed | **n** | y (homebrew value, else PS) | `Wave6*`, `KlutzEmbargo.test.ts` | none |
| Type | defensive matchups | y (official 18 only, `TypeForge.tsx:75`) | y (`TypeDictionary.ts:80-104`) | `TypeDictionary.test.ts` | `CampaignHomebrewIntegration.test.ts:30` |
| Type | offensive matchups | y | y | `TypeDictionary.test.ts` | `CampaignHomebrewIntegration.test.ts:174` |
| Type | custom ↔ custom matchups | **n** | y | n/a | none |
| Type | status immunities | y (5 majors, `TypeForge.tsx:15`) | y (`immunity.ts:330`) | `homebrewParity.test.ts:180` | `homebrewParity.test.ts:180, :187` |
| Type | colour | y | UI (`TurnResolutionModal.tsx:66`, Compendium) | n/a | `components/.../CompendiumTypeColours.test.tsx` |
| Status | rules | y (`ConditionClinic.tsx:167`) | y (`statusRules`) | `StatusConditions.test.ts`, `Sleep.test.ts`, `Confusion.test.ts` | `homebrewParity.test.ts:397` (Thorn Shield), `:588` (Sharpened) |
| Status | duration panel (turns, rolled range, before_move, ends_with_source, ends_on_own_move, ends_after_move) | y (`StatusDurationFields.tsx:11-16`) | y (`statusDuration`) | `Sleep.test.ts`, `Confusion.test.ts`, `Wave6Volatiles*.test.ts` | `HomebrewFieldAndDurations.test.ts:18, :30`; editor `ConditionClinic.test.tsx:17` |
| Status | other StatusDurations fields (needs_status, end_status, removes_type, needs_airborne, max_layers, layer_boosts, values, if_acted, if_pending, last_move) | **n** | y | `Wave5*.test.ts`, `Wave7Lows*.test.ts` | none |
| Status | Volatile checkbox (`is_volatile`) | y (`ConditionClinic.tsx:20`) | **n**: `RuleEvaluator.ts:104` uses the fixed `VOLATILE_STATUS_IDS` (`ruleHelpers.ts:108`) | n/a | none |
| Status | abbreviation, colour, cure text, catch DC modifier | y | **n** (nothing outside the editor reads them) | n/a | none |
| Weather / terrain | rules | y | y (`fieldRules`, `residuals.ts:131, :137`) | `WeatherTerrainDamage.test.ts`, `PsychicTerrain.test.ts` | `CampaignHomebrewIntegration.test.ts:46, :90` |
| Weather | counts_as | via a rule | y (`weatherRuleChain`) | `homebrewParity.test.ts:68` | `homebrewParity.test.ts:68` |
| Weather / terrain / room | Duration field | y (`EnvironmentForge.tsx:98-102`) | **n** (the setter's `duration` param, default 5, `actions/field.ts:54`; DM controls set no counter, `DMBattlePage.tsx:320`) | `FieldDuration.test.ts` | none |
| Room | rules | y | passive only (no room `on_turn_end`) | `CampaignHomebrewIntegration.test.ts:290, :320, :345` (official rooms) | none |
| Weather / terrain / room | an override of an official entry is restored on removal | n/a | **n** (`useHomebrewSync.ts:107, :131` delete the key) | n/a | `useHomebrewSync.test.ts:127` (routing only) |
| Hazard | on_enter_field rules, layers via add_hazard | y | y (`TurnShared.ts:600`) | `Hazards.test.ts` | `Hazards.test.ts:66` |
| Side condition | rules (passive, on_turn_end, on_enter_field slot) | y | y | `StallAndTailwind.test.ts`, `Wave5*.test.ts` | `HomebrewFieldAndDurations.test.ts:37`; `homebrewParity.test.ts:414`; editor `EnvironmentForge.test.tsx:53` |
| Side condition | in the rule-builder pickers | **n** (`useDynamicList.ts:8` has no source; free text) | n/a | n/a | none |
| Trainer skill | rules | y (`TrainerSkillTree.tsx:117`) | y via `active_perks` | n/a (no official skills) | `CampaignHomebrewIntegration.test.ts:194` (slug key `'rallying-cry'`; production keys `'rallying cry'`) |
| Trainer skill | assign a skill to a trainer | **n** (nothing writes `active_perks`) | y (`battleSetup.ts:144`) | n/a | `battleSetup.test.ts` copies the field |
| Trainer skill | skill kind (aura / action / passive), requirements | y | **n** (every kind runs as an aura) | n/a | editor only: `ConditionClinic.test.tsx:40` |
| Sync | registries, rename, cleanup | n/a | y | n/a | `hooks/__tests__/useHomebrewSync.test.ts:41, :114, :127` |
| Rule builder pickers | dynamic lists | n/a | n/a | n/a | `hooks/__tests__/useDynamicList.test.ts` |

Per entity (counted from the table above; "engine reads" includes UI-only and partial reads, "homebrew test" = any non-editor test, production-shaped or not):

| Entity | Capabilities | Editor exposes | Engine reads | Homebrew test |
|---|---|---|---|---|
| Species | 13 | 12 | 10 | 3 |
| Ability | 4 | 4 | 3 | 3 |
| Move | 9 | 6 | 9 | 5 |
| Item (held, bag, ball) | 8 | 6 | 6 | 5 |
| Type | 5 | 4 | 5 | 4 |
| Status | 5 | 4 | 3 | 2 |
| Field (weather, terrain, room, hazard, side) | 8 | 6 | 5 | 5 |
| Trainer skill | 3 | 2 | 2 | 2 |
| **Total** | 55 | 44 (80%) | 43 (78%) | 29 (52%) |

## RuleDictionary coverage (generated)

Generated from the live registries (a throwaway vitest dump, no src change). "Official data using it" counts rules in data/abilities.ts, items.ts, MoveMechanics.ts, statuses.ts, fields.ts and the rules ShowdownMoveRules builds from psMoves.json (ps_moves). "Test naming the id" = a test file that contains the id as a string literal, which is how homebrew-shaped tests build rules. "Official-entry test" = a test file that names an official entry using it (indirect; it shows the path runs, not that this id is asserted).

| | Total | Used by official data | Test names the id | Official-entry test | Any test |
|---|---|---|---|---|---|
| events | 29 | 28 | 25 (86%) | 28 (96%) | 28 (96%) |
| conditions | 59 | 54 | 39 (66%) | 54 (91%) | 55 (93%) |
| actions | 228 | 224 | 188 (82%) | 222 (97%) | 226 (99%) |

### Events (29)

Read for = the entity rule lists the engine actually runs that event on (A ability, I held item, P trainer skill, S status, M move, W weather, T terrain, R room, H hazard, SC side condition). Every event is offered by every rule editor, whatever this column says.

| Event | Read for | Official data using it (rules) | Test naming the id (files: first) | Official-entry test (entry) |
|---|---|---|---|---|
| `passive` | A I P S M W T R SC | abilities 272, moves 218, items 138, statuses 38, side_conditions 24, weather 19, terrain 8, rooms 3 | 61: components/organisms/DynamicRuleBuilder.test.tsx | engine/DamageCalculator.test.ts (adaptability) |
| `on_turn_start` | A I P | abilities 20, items 2 | 7: engine/CampaignHomebrewIntegration.test.ts | engine/MechanicsFidelity.test.ts (gulp-missile) |
| `on_update` | A I | items 14, abilities 2 | 5: engine/TurnPreview.test.ts | engine/Wave5Close.test.ts (commander) |
| `on_turn_end` | A I P S W T SC | abilities 17, statuses 14, items 7, weather 2, side_conditions 2, terrain 1 | 16: engine/AbilitiesBacklog.test.ts | engine/Wave7Lows2.test.ts (bad-dreams) |
| `on_enter_field` | A I P H SC | abilities 48, hazards 8, items 3, side_conditions 2 | 14: engine/AbilitiesAHBacklog.test.ts | engine/Wave7Lows2.test.ts (anticipation) |
| `on_side_condition_start` | A | abilities 1 | **none** | engine/AbsorbAbilities.test.ts (wind-rider) |
| `on_attack_hit` | A I P S M | ps_moves 323, moves 296, abilities 22, items 3, statuses 1 | 31: engine/AbilitiesBacklog.test.ts | engine/AbilitiesBacklog.test.ts (anger-point) |
| `on_try_hit` | M | moves 4 | 2: engine/Gen9LastMoves.test.ts | engine/Gen9LastMoves.test.ts (uproar) |
| `on_after_move` | A I P M | ps_moves 56, moves 29, items 4, abilities 1 | 6: engine/Gen9LastMoves.test.ts | engine/AbilityHooks.test.ts (magician) |
| `on_hit_taken` | A S | abilities 4, statuses 4 | 2: engine/AbilitiesAHBacklog.test.ts | engine/BattleStatePersistence.test.ts (disguise) |
| `on_eat_berry` | A | abilities 2 | 1: engine/homebrewParity.test.ts | engine/Wave7Lows.test.ts (cheek-pouch) |
| `on_bag_use` | I | items 41 | 1: engine/BagItems.test.ts | components/atoms/ItemSprite.test.tsx (potion) |
| `on_catch_attempt` | I | items 35 | 2: engine/Catching.test.ts | components/organisms/modals/EditPokemonModal/EditPokemonProfile.test.tsx (poke-ball) |
| `on_protect_hit` | S | statuses 6 | 1: engine/homebrewParity.test.ts | engine/MoveMechanics.test.ts (spiky shield protected) |
| `on_foe_ko` | A | abilities 1 | 2: engine/Wave5Finish.test.ts | engine/AbilityHooks.test.ts (battle-bond) |
| `on_ally_faint` | A I P | abilities 2 | 1: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (power-of-alchemy) |
| `on_damage_taken` | A I P | items 29, abilities 7 | 5: engine/AbilitiesAHBacklog.test.ts | engine/OnHitScoping.test.ts (cotton-down) |
| `on_hp_drops_below` | A I | items 20, abilities 2 | 4: engine/MechanicsFidelity.test.ts | engine/Wave7Lows.test.ts (anger-shell) |
| `on_fainting` | A I P | abilities 9 | 4: engine/AbilitiesAHBacklog.test.ts | engine/Wave5Leftovers.test.ts (aftermath) |
| `on_stat_drop` | A I | abilities 2, items 1 | 2: engine/MechanicsFidelity.test.ts | engine/Wave7Lows.test.ts (competitive) |
| `on_using_move` | A | abilities 4 | **none** | engine/MechanicsFidelity.test.ts (gulp-missile) |
| `on_weather_change` | A | abilities 6 | 1: engine/Wave7Lows4.test.ts | engine/Wave7Lows.test.ts (forecast) |
| `on_healing` | (none) | **none** | **none** | n/a |
| `on_damage_calculation` | A I S | abilities 2 | 1: engine/HomebrewProperties.test.ts | engine/ContactRecoil.test.ts (magic-guard) |
| `on_switch_out` | A I P | abilities 3 | 1: engine/Wave7Lows.test.ts | engine/AbilitiesBacklog.test.ts (natural-cure) |
| `on_before_move_execution` | A I P | abilities 5 | 1: engine/HomebrewProperties.test.ts | engine/MoldBreaker.test.ts (armor-tail) |
| `on_before_move` | S | statuses 23 | 1: engine/battleSetup.test.ts | engine/Flinch.test.ts (flinched) |
| `on_flinch` | A | abilities 1 | **none** | engine/Flinch.test.ts (steadfast) |
| `on_form_shift` | A I P | abilities 12 | 1: engine/AbilityHooks.test.ts | engine/Wave7Lows.test.ts (forecast) |

### Conditions (59)

Groups: Move 20, Pokémon state 9, Who / relationship 8, Turn and order 7, Identity 6, Field 6, Catching 2, Chance 1

| Condition | Group | Official data using it (rules) | Test naming the id (files: first) | Official-entry test (entry) |
|---|---|---|---|---|
| `check_same_species` | Catching | items 1 | **none** | engine/Catching.test.ts (love-ball) |
| `check_catch_situation` | Catching | items 5 | 1: engine/Catching.test.ts | components/organisms/battle/CatchAssistantModal.test.tsx (dive-ball) |
| `check_chance` | Chance | statuses 8, abilities 4, items 1, moves 1 | 4: engine/AbilitiesBacklog.test.ts | components/organisms/battle/TrainerBattlePanel.test.tsx (cursed-body) |
| `check_weather` | Field | moves 53, abilities 47, items 2 | 11: engine/Accuracy.test.ts | engine/WeatherSuppressionSelfDrops.test.ts (chlorophyll) |
| `check_terrain` | Field | moves 16, items 6, abilities 4 | 2: engine/PredefinedAbilitySchema.test.ts | engine/MoldBreaker.test.ts (grass-pelt) |
| `check_side_condition` | Field | side_conditions 4, abilities 1, moves 1 | **none** | engine/AbsorbAbilities.test.ts (wind-rider) |
| `check_hazard` | Field | hazards 5 | **none** | engine/WeatherHazards.test.ts (spikes) |
| `check_grounded` | Field | moves 12, terrain 9, hazards 7, abilities 1 | 3: engine/PsychicTerrain.test.ts | engine/Wave7Lows4.test.ts (arena-trap) |
| `check_room` | Field | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (room-service) |
| `check_type` | Identity | statuses 7, weather 6, moves 5, items 4, hazards 3, abilities 1, side_conditions 1 | 6: engine/CampaignHomebrewIntegration.test.ts | engine/MoveConditions.test.ts (magnet-pull) |
| `check_species` | Identity | items 38, abilities 35, moves 20 | 4: engine/SpeciesItems.test.ts | engine/AbilityHooks.test.ts (battle-bond) |
| `check_form` | Identity | abilities 31, moves 6 | 2: engine/Wave6MoveHandlers.test.ts | engine/BattleStatePersistence.test.ts (disguise) |
| `check_species_tag` | Identity | items 1 | **none** | engine/Catching.test.ts (beast-ball) |
| `check_nfe` | Identity | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (eviolite) |
| `check_ability` | Identity | moves 8, items 6, abilities 4 | 3: engine/Wave5Finish.test.ts | engine/Wave5Leftovers.test.ts (aftermath) |
| `check_move_category` | Move | abilities 20, side_conditions 10, items 8, statuses 3, weather 2 | 2: engine/Wave7Lows2.test.ts | engine/DamageModifierScoping.test.ts (battery) |
| `check_move_type` | Move | items 102, abilities 26, weather 6, terrain 4, statuses 3 | 5: engine/DamageModifierScoping.test.ts | components/organisms/battle/TrainerBattlePanel.test.tsx (blaze) |
| `check_move_flag` | Move | abilities 26, statuses 23, side_conditions 4, items 3 | 5: engine/HomebrewProperties.test.ts | engine/Wave5Leftovers.test.ts (aftermath) |
| `check_move_out_of_pp` | Move | items 1 | 1: engine/Wave7Lows2.test.ts | engine/Wave7Lows2.test.ts (leppa-berry) |
| `check_hits_substitute` | Move | items 36 | 1: engine/Wave7Lows2.test.ts | engine/DamageModifierScoping.test.ts (occa-berry) |
| `check_move_bp` | Move | items 3, abilities 1 | 1: engine/ruleEngine.test.ts | engine/ruleEngine.test.ts (technician) |
| `check_move_action` | Move | **none** | **none** | n/a |
| `check_move_secondary` | Move | abilities 1 | **none** | engine/Wave7Lows.test.ts (sheer-force) |
| `check_rolled_power` | Move | moves 2 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (present) |
| `check_type_effectiveness` | Move | items 37, abilities 3, moves 2 | **none** | engine/DamageModifierScoping.test.ts (filter) |
| `check_critical` | Move | side_conditions 8, abilities 2 | **none** | engine/AbilitiesBacklog.test.ts (anger-point) |
| `check_move_target` | Move | side_conditions 3 | **none** | engine/Wave5Close.test.ts (wide guard) |
| `check_move_name` | Move | abilities 14, statuses 3, weather 2, terrain 1 | **none** | engine/DamageModifierScoping.test.ts (aerilate) |
| `check_damaged_by_target` | Move | moves 2 | 1: engine/Wave6ConditionalPower.test.ts | engine/Wave6ConditionalPower.test.ts (avalanche) |
| `check_move_priority` | Move | abilities 3, side_conditions 1 | 1: engine/HomebrewProperties.test.ts | engine/MoldBreaker.test.ts (armor-tail) |
| `check_damage_category` | Move | abilities 3 | **none** | engine/Wave7Lows.test.ts (anger-shell) |
| `check_damage_will_ko` | Move | **none** | **none** | n/a |
| `check_move_effectiveness` | Move | abilities 3 | 1: engine/HomebrewProperties.test.ts | engine/SignatureTransformations.test.ts (neuroforce) |
| `check_original_move_type` | Move | abilities 6 | 2: engine/AbilitiesBacklog.test.ts | engine/DamageModifierScoping.test.ts (aerilate) |
| `check_move_is_direct_damage` | Move | **none** | 1: engine/Wave7Lows4.test.ts | n/a |
| `check_status` | Pokémon state | moves 24, abilities 17, items 17, terrain 1 | 9: engine/Catching.test.ts | engine/Wave5Close.test.ts (commander) |
| `check_hp_percent` | Pokémon state | items 24, abilities 23, moves 9, terrain 1 | 8: components/organisms/DynamicRuleBuilder.test.tsx | components/organisms/battle/TrainerBattlePanel.test.tsx (blaze) |
| `check_stat_stage` | Pokémon state | items 2, moves 2 | 1: engine/runRules.test.ts | engine/MechanicsFidelity.test.ts (white-herb) |
| `check_held_item` | Pokémon state | moves 21, abilities 6, items 1 | 3: engine/AbilityHooks.test.ts | engine/rolls.test.ts (harvest) |
| `check_stat_comparison` | Pokémon state | **none** | **none** | n/a |
| `check_nature_lowers` | Pokémon state | items 5 | 1: engine/MoveConditions.test.ts | engine/HeldItemsBacklog.test.ts (aguav-berry) |
| `check_dynamic_property` | Pokémon state | moves 22, side_conditions 10, statuses 4, abilities 2, weather 2 | **none** | engine/Wave7Lows.test.ts (power-of-alchemy) |
| `check_status_value` | Pokémon state | moves 1 | 1: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (stockpile) |
| `check_combatant_field` | Pokémon state | moves 33, abilities 5, items 2 | 8: engine/AbilitiesAHBacklog.test.ts | engine/BattleStatePersistence.test.ts (disguise) |
| `check_turns_on_field` | Turn and order | abilities 3 | 3: engine/HomebrewProperties.test.ts | engine/WeatherStatAbilities.test.ts (slow-start) |
| `check_will_move` | Turn and order | moves 3, items 1 | **none** | engine/Accuracy.test.ts (zoom-lens) |
| `check_moves_used` | Turn and order | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (last-resort) |
| `check_is_last` | Turn and order | abilities 1 | **none** | engine/TurnQueue.test.ts (analytic) |
| `check_pending_move` | Turn and order | moves 3 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (sucker-punch) |
| `check_turn_move` | Turn and order | moves 3 | 1: engine/Wave6TurnPower.test.ts | engine/Wave6TurnPower.test.ts (fusion-bolt) |
| `check_active_count` | Turn and order | side_conditions 8, moves 4 | **none** | engine/Wave6Volatiles2.test.ts (follow-me) |
| `check_attacker_is_ally` | Who / relationship | abilities 3 | **none** | engine/DamageModifierScoping.test.ts (battery) |
| `check_is_attacker` | Who / relationship | abilities 27, side_conditions 10, statuses 1 | 5: engine/AbilitiesAHBacklog.test.ts | engine/TurnQueue.test.ts (analytic) |
| `check_is_target` | Who / relationship | abilities 8 | 2: engine/OnHitScoping.test.ts | engine/Wave5Leftovers.test.ts (aftermath) |
| `check_target_is_ally` | Who / relationship | moves 3, abilities 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/AbilitiesBacklog.test.ts (friend-guard) |
| `check_target_is_self` | Who / relationship | **none** | **none** | n/a |
| `check_attacker_is_enemy` | Who / relationship | abilities 3 | 1: engine/HomebrewProperties.test.ts | engine/MoldBreaker.test.ts (armor-tail) |
| `check_same_gender` | Who / relationship | abilities 2, items 1 | 1: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (rivalry) |
| `check_target_relationship` | Who / relationship | abilities 4 | **none** | engine/MoldBreaker.test.ts (armor-tail) |

### Actions (228)

Groups: engine-read passive 133, property (propertyActions.ts) 37, handler: actions/stats.ts 12, handler: actions/abilities.ts 12, handler: actions/damage.ts 9, handler: actions/field.ts 8, handler: actions/items.ts 8, handler: actions/moves.ts 7, handler: actions/status.ts 2

| Action | Group | Official data using it (rules) | Test naming the id (files: first) | Official-entry test (entry) |
|---|---|---|---|---|
| `multiply_stat` | engine-read passive | abilities 26, items 21, side_conditions 3, weather 2 | 11: components/organisms/DynamicRuleBuilder.test.tsx | engine/WeatherSuppressionSelfDrops.test.ts (chlorophyll) |
| `boost_best_stat` | engine-read passive | abilities 2 | 1: engine/Wave4Abilities.test.ts | engine/Wave4Abilities.test.ts (protosynthesis) |
| `extend_field_duration` | engine-read passive | items 6 | **none** | engine/FieldDuration.test.ts (damp-rock) |
| `contact_recoil` | engine-read passive | abilities 2, items 1 | 3: engine/HomebrewProperties.test.ts | engine/ContactRecoil.test.ts (iron-barbs) |
| `block_item_effect` | engine-read passive | abilities 3 | 2: engine/AbilitiesAHBacklog.test.ts | engine/Unnerve.test.ts (as-one-glastrier) |
| `bypass_status_immunity` | engine-read passive | abilities 1 | 2: engine/AbilitiesAHBacklog.test.ts | engine/homebrewParity.test.ts (corrosion) |
| `copy_move_by_flag` | engine-read passive | abilities 1 | 3: engine/AbilitiesAHBacklog.test.ts | engine/Wave7Lows4.test.ts (dancer) |
| `trap_opponents` | engine-read passive | abilities 2 | 2: engine/Wave7Lows4.test.ts | engine/Wave7Lows4.test.ts (arena-trap) |
| `prevents_switch` | engine-read passive | statuses 6, side_conditions 1 | **none** | engine/MoveVolatiles.test.ts (partially trapped) |
| `extend_status_duration` | engine-read passive | items 1 | **none** | engine/MoveVolatiles.test.ts (grip-claw) |
| `set_status_value` | engine-read passive | items 1 | **none** | engine/MoveVolatiles.test.ts (binding-band) |
| `catch_multiplier` | engine-read passive | items 32 | 2: engine/Catching.test.ts | components/organisms/modals/EditPokemonModal/EditPokemonProfile.test.tsx (poke-ball) |
| `catch_rate_modifier` | engine-read passive | items 1 | 1: engine/Catching.test.ts | engine/Catching.test.ts (heavy-ball) |
| `auto_catch` | engine-read passive | items 2 | 1: engine/Catching.test.ts | engine/Catching.test.ts (master-ball) |
| `skip_charge_turn` | engine-read passive | items 1 | 1: engine/homebrewParity.test.ts | engine/MoveConditions.test.ts (power-herb) |
| `inflicted_status_turns` | engine-read passive | moves 2 | 1: engine/homebrewParity.test.ts | engine/Wave5Close.test.ts (psychic-noise) |
| `status_countdown_multiplier` | engine-read passive | abilities 1 | 1: engine/homebrewParity.test.ts | engine/Sleep.test.ts (early-bird) |
| `switch_out_below_hp` | engine-read passive | abilities 2 | 2: engine/BadgeOnlyAbilities.test.ts | engine/Wave7Lows2.test.ts (emergency-exit) |
| `cannot_miss` | engine-read passive | abilities 1, moves 1 | 1: engine/homebrewParity.test.ts | engine/Accuracy.test.ts (no-guard) |
| `type_guard` | engine-read passive | abilities 1 | 1: engine/homebrewParity.test.ts | engine/Wave7Lows2.test.ts (flower-veil) |
| `side_stat_multiplier` | engine-read passive | abilities 2 | 1: engine/homebrewParity.test.ts | engine/Wave7Lows4.test.ts (flower-gift) |
| `cannot_be_copied` | engine-read passive | abilities 21 | 2: engine/Wave7Lows.test.ts | engine/AbilityHooks.test.ts (battle-bond) |
| `suppress_secondary_effects` | engine-read passive | abilities 1 | 1: engine/homebrewParity.test.ts | engine/Wave7Lows.test.ts (sheer-force) |
| `secondary_chance_multiplier` | engine-read passive | abilities 1, side_conditions 1 | 1: engine/homebrewParity.test.ts | engine/homebrewParity.test.ts (serene-grace) |
| `suppress_field_abilities` | engine-read passive | abilities 1 | 1: engine/homebrewParity.test.ts | engine/TurnImmobilization.test.ts (neutralizing-gas) |
| `unsuppressable` | engine-read passive | abilities 9 | 2: engine/Wave7Lows.test.ts | engine/AbilityHooks.test.ts (battle-bond) |
| `modify_priority` | engine-read passive | abilities 3, moves 1 | 1: engine/homebrewParity.test.ts | engine/ShowdownFlagAbilities.test.ts (gale-wings) |
| `move_override` | engine-read passive | moves 58 | 11: engine/Wave5Close.test.ts | engine/Wave7Lows.test.ts (spit-up) |
| `multi_hit_min` | engine-read passive | items 1 | 2: engine/Wave7Lows4.test.ts | engine/MoveMechanics.test.ts (loaded-dice) |
| `multi_hit_max` | engine-read passive | abilities 1 | 1: engine/homebrewParity.test.ts | engine/MoveConditions.test.ts (skill-link) |
| `suppress_ability` | engine-read passive | statuses 3 | **none** | engine/MoveVolatilesPs.test.ts (gastro-acid) |
| `berry_pinch_threshold` | engine-read passive | abilities 1 | **none** | engine/HeldItemsBacklog.test.ts (gluttony) |
| `berry_effect_multiplier` | engine-read passive | abilities 1 | 1: engine/homebrewParity.test.ts | engine/MoveConditions.test.ts (ripen) |
| `always_critical` | engine-read passive | abilities 1 | 2: engine/AbilitiesBacklog.test.ts | engine/StatusAliases.test.ts (merciless) |
| `boost_critical_stage` | engine-read passive | statuses 3, items 2, abilities 1 | 2: engine/HeldItemsBacklog.test.ts | engine/ShowdownMoveData.test.ts (super-luck) |
| `copied_with_boosts` | engine-read passive | statuses 4 | 1: engine/homebrewParity.test.ts | engine/ShowdownMoveData.test.ts (focus energy) |
| `focus_critical_rate` | engine-read passive | items 3 | **none** | engine/HeldItemsBacklog.test.ts (lucky-punch) |
| `bypass_hazard` | engine-read passive | abilities 2, items 1 | **none** | engine/AbilitiesBacklog.test.ts (mountaineer) |
| `status_immunity_all` | engine-read passive | abilities 2, terrain 1 | 2: engine/MoveConditions.test.ts | engine/Wave7Lows4.test.ts (purifying-salt) |
| `block_status` | engine-read passive | terrain 2, abilities 1, statuses 1, weather 1, side_conditions 1 | 4: engine/AllyStatusImmunity.test.ts | engine/Wave7Lows.test.ts (leaf-guard) |
| `ignore_stat_drops` | engine-read passive | statuses 1, side_conditions 1 | 2: engine/CombatantProperties.test.ts | engine/Wave5Leftovers.test.ts (substitute) |
| `ignore_stat_stages` | engine-read passive | abilities 1 | **none** | engine/Accuracy.test.ts (unaware) |
| `powder_immunity` | engine-read passive | abilities 1, items 1 | **none** | engine/WeatherStatAbilities.test.ts (overcoat) |
| `can_bypass_trapping` | engine-read passive | items 1 | **none** | engine/HeldItemsBacklog.test.ts (shed-shell) |
| `block_healing` | engine-read passive | statuses 1 | **none** | engine/Wave5Close.test.ts (heal block) |
| `infiltrates` | engine-read passive | abilities 1 | 1: engine/Wave5Finish.test.ts | engine/Wave5Close.test.ts (infiltrator) |
| `contact_ignores_protect` | engine-read passive | abilities 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (unseen-fist) |
| `intimidate_reaction` | engine-read passive | abilities 1, items 1 | 2: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (rattled) |
| `protect_ability` | engine-read passive | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (ability-shield) |
| `negate_type_immunity` | engine-read passive | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (ring-target) |
| `mirror_armor` | engine-read passive | abilities 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (mirror-armor) |
| `opportunist` | engine-read passive | abilities 1, items 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (opportunist) |
| `synchronize` | engine-read passive | abilities 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (synchronize) |
| `add_status_on_inflict` | engine-read passive | abilities 1 | 1: engine/Wave7Lows4.test.ts | engine/Wave7Lows4.test.ts (poison-puppeteer) |
| `pass_status_back` | engine-read passive | items 1 | 1: engine/Wave7Lows2.test.ts | engine/Wave7Lows2.test.ts (destiny-knot) |
| `pressure` | engine-read passive | abilities 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (pressure) |
| `sticky_hold` | engine-read passive | abilities 1 | 2: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (sticky-hold) |
| `liquid_ooze` | engine-read passive | abilities 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (liquid-ooze) |
| `recoil_immunity` | engine-read passive | abilities 1 | 1: engine/AbilityHooks.test.ts | engine/AbilityHooks.test.ts (rock-head) |
| `suppress_own_item` | engine-read passive | abilities 1, statuses 1 | 1: engine/KlutzEmbargo.test.ts | engine/KlutzEmbargo.test.ts (klutz) |
| `ignores_klutz` | engine-read passive | items 7 | **none** | engine/KlutzEmbargo.test.ts (macho-brace) |
| `moves_last` | engine-read passive | abilities 2, items 2 | 3: engine/CombatantProperties.test.ts | engine/TurnQueue.test.ts (mycelium-might) |
| `moves_first_in_bracket` | engine-read passive | items 2, abilities 1 | 2: engine/HeldItemsBacklog.test.ts | engine/TurnQueue.test.ts (quick-draw) |
| `modify_accuracy` | engine-read passive | abilities 6, items 4, statuses 1 | 1: engine/Accuracy.test.ts | engine/Accuracy.test.ts (compound-eyes) |
| `set_accuracy` | engine-read passive | moves 8, abilities 1 | 3: engine/Accuracy.test.ts | engine/Wave7Lows.test.ts (wonder-skin) |
| `ignore_type_immunity` | engine-read passive | abilities 2 | 1: engine/AbilityHooks.test.ts | engine/Accuracy.test.ts (minds-eye) |
| `ignore_evasion` | engine-read passive | abilities 3 | 1: engine/Accuracy.test.ts | engine/Accuracy.test.ts (illuminate) |
| `mold_breaker_immune` | engine-read passive | abilities 3 | 2: engine/MoldBreaker.test.ts | engine/homebrewParity.test.ts (aura-break) |
| `draining_boost` | engine-read passive | items 1 | 1: engine/ShowdownMoveData.test.ts | engine/MoveVolatiles.test.ts (big-root) |
| `is_grounded` | engine-read passive | statuses 2, items 1, side_conditions 1 | **none** | engine/Wave5Close.test.ts (iron-ball) |
| `scale_by_stat` | engine-read passive | moves 1 | 1: engine/MoveConditions.test.ts | engine/MoveConditions.test.ts (body-press) |
| `override_defending_stat` | engine-read passive | moves 3 | **none** | engine/DamageCalculator.test.ts (psyshock) |
| `use_target_offense` | engine-read passive | moves 1 | 1: engine/Wave6StatOverrides.test.ts | engine/Wave6StatOverrides.test.ts (foul-play) |
| `crash_damage` | engine-read passive | moves 1 | 1: engine/Wave6CrashDamage.test.ts | engine/Wave6CrashDamage.test.ts (steel-beam) |
| `ignore_defense_stages` | engine-read passive | moves 2 | 1: engine/Wave6StatOverrides.test.ts | engine/Wave6StatOverrides.test.ts (darkest-lariat) |
| `reverse_speed_order` | engine-read passive | rooms 1 | **none** | components/organisms/BattleSetup/Step1Settings.test.tsx (trick room) |
| `priority_immunity` | engine-read passive | terrain 1 | 1: engine/PsychicTerrain.test.ts | engine/DamageCalculator.test.ts (psychic) |
| `suppress_held_items` | engine-read passive | rooms 1 | **none** | engine/TurnImmobilization.test.ts (magic room) |
| `swap_defenses` | engine-read passive | rooms 1 | **none** | engine/fieldOptions.test.ts (wonder room) |
| `counts_as` | engine-read passive | weather 8 | 2: engine/WeatherTerrainDamage.test.ts | engine/fieldOptions.test.ts (snow) |
| `lock_move` | engine-read passive | moves 6 | 2: engine/Wave6LockIn.test.ts | engine/Wave6LockIn.test.ts (outrage) |
| `locks_move` | engine-read passive | statuses 1 | 1: engine/Gen9LastMoves.test.ts | engine/Gen9LastMoves.test.ts (uproar) |
| `block_status_field` | engine-read passive | statuses 1 | 1: engine/Gen9LastMoves.test.ts | engine/Gen9LastMoves.test.ts (uproar) |
| `stall_counter` | engine-read passive | moves 1 | 1: engine/Gen9LastMoves.test.ts | engine/Gen9LastMoves.test.ts (ally-switch) |
| `swap_with_ally` | engine-read passive | moves 1 | 1: engine/Gen9LastMoves.test.ts | engine/Gen9LastMoves.test.ts (ally-switch) |
| `revive_party_member` | engine-read passive | moves 1 | 1: engine/Gen9LastMoves.test.ts | engine/Gen9LastMoves.test.ts (revival-blessing) |
| `redirect_moves` | engine-read passive | statuses 2 | 1: engine/Wave6Volatiles2.test.ts | engine/Wave6Volatiles2.test.ts (follow me) |
| `track_target` | engine-read passive | abilities 2, moves 1 | 1: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (propeller-tail) |
| `imprison_moves` | engine-read passive | statuses 1 | 1: engine/Wave6Volatiles2.test.ts | engine/Wave6Volatiles2.test.ts (imprison) |
| `always_hit` | engine-read passive | statuses 2 | 1: engine/Wave6Volatiles2.test.ts | engine/Wave6Volatiles2.test.ts (minimize) |
| `category_by_stat` | engine-read passive | moves 4 | 2: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (photon-geyser) |
| `modify_target` | engine-read passive | moves 1 | 1: engine/Wave6Tera.test.ts | engine/Wave6Tera.test.ts (tera-starstorm) |
| `eject_on_hit` | engine-read passive | items 2 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (eject-button) |
| `ignore_weather` | engine-read passive | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave7Lows4.test.ts (utility-umbrella) |
| `leave_one_hp` | engine-read passive | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (false-swipe) |
| `roll_power` | engine-read passive | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (present) |
| `reorder_target` | engine-read passive | moves 2 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (after-you) |
| `delay_attack` | engine-read passive | moves 2 | 1: engine/Wave6FutureSight.test.ts | engine/Wave6FutureSight.test.ts (future-sight) |
| `charge_status` | engine-read passive | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (beak-blast) |
| `eject_on_drop` | engine-read passive | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (eject-pack) |
| `disable_status_moves` | engine-read passive | items 1 | 1: engine/Wave6HeldItems.test.ts | engine/Wave6HeldItems.test.ts (assault-vest) |
| `field_counter` | engine-read passive | moves 1 | 2: engine/Wave6Shortcuts.test.ts | engine/Wave6TurnPower.test.ts (echoed-voice) |
| `call_forward` | engine-read passive | moves 1 | 1: engine/Wave6TurnPower.test.ts | engine/Wave6TurnPower.test.ts (round) |
| `combo_move` | engine-read passive | moves 3 | 2: engine/Wave6Shortcuts.test.ts | engine/Wave6TurnPower.test.ts (fire-pledge) |
| `force_stab` | engine-read passive | moves 6 | 1: engine/Wave6TurnPower.test.ts | engine/Wave6TurnPower.test.ts (fire-pledge) |
| `resist_at_full_hp` | engine-read passive | abilities 1 | **none** | engine/SignatureTransformations.test.ts (tera-shell) |
| `neutralize_weakness` | engine-read passive | weather 1 | **none** | engine/Wave5Finish.test.ts (strong winds) |
| `multiply_base_power` | engine-read passive | moves 23, terrain 5, statuses 2, abilities 1 | 6: engine/Wave4Abilities.test.ts | engine/Wave4Abilities.test.ts (supreme-overlord) |
| `multi_hit_move` | engine-read passive | moves 31 | 4: engine/MoveMechanics.test.ts | engine/homebrewParity.test.ts (double-kick) |
| `multi_accuracy` | engine-read passive | moves 3 | 1: engine/MoveConditions.test.ts | engine/MoveConditions.test.ts (triple-kick) |
| `charge_move` | engine-read passive | moves 16 | 1: engine/MoveConditions.test.ts | engine/Wave5Leftovers.test.ts (solar-beam) |
| `recharge_move` | engine-read passive | moves 10 | **none** | pages/homebrew/MoveForge.test.tsx (hyper-beam) |
| `ohko_move` | engine-read passive | moves 4 | 1: engine/Accuracy.test.ts | engine/SturdyFocusSash.test.ts (fissure) |
| `fixed_damage_move` | engine-read passive | moves 12 | 4: engine/FinalGambit.test.ts | engine/MoveConditions.test.ts (counter) |
| `self_destruct_move` | engine-read passive | moves 7 | 2: engine/FinalGambit.test.ts | engine/AbilitiesBatch1.test.ts (self-destruct) |
| `recoil_half_hp_move` | engine-read passive | moves 1 | **none** | engine/ContactRecoil.test.ts (mind-blown) |
| `call_own_move` | engine-read passive | moves 4 | 2: engine/Wave5Close.test.ts | engine/Wave5Close.test.ts (metronome) |
| `instruct_target` | engine-read passive | moves 1 | **none** | engine/Wave5Close.test.ts (instruct) |
| `pivot_move` | engine-read passive | moves 8 | 1: engine/Wave7Lows3.test.ts | engine/Wave7Lows3.test.ts (baton-pass) |
| `phaze_move` | engine-read passive | moves 4 | **none** | engine/MoveMechanics.test.ts (whirlwind) |
| `bypass_protection` | engine-read passive | moves 10 | **none** | engine/Wave5Close.test.ts (feint) |
| `bypass_semi_invulnerability` | engine-read passive | moves 13 | 2: engine/Wave5Leftovers.test.ts | engine/Accuracy.test.ts (hurricane) |
| `scatter_hazard_move` | engine-read passive | moves 6 | 1: engine/Hazards.test.ts | engine/WeatherHazards.test.ts (spikes) |
| `give_item_to_ally` | engine-read passive | abilities 1 | 2: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (symbiosis) |
| `move_fails` | engine-read passive | moves 37 | 5: engine/Wave5Close.test.ts | engine/Sleep.test.ts (snore) |
| `extra_weakness` | engine-read passive | statuses 1 | 1: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (tar shot) |
| `modify_type_effectiveness` | engine-read passive | moves 2 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (freeze-dry) |
| `protect_side` | engine-read passive | side_conditions 4 | **none** | engine/Wave5Close.test.ts (wide guard) |
| `lets_status_moves_through` | engine-read passive | statuses 4 | 1: engine/homebrewParity.test.ts | engine/ShowdownMoveData.test.ts (burning bulwark protected) |
| `broken_by_feint` | engine-read passive | side_conditions 4 | 1: engine/homebrewParity.test.ts | engine/Wave5Close.test.ts (wide guard) |
| `swap_stats_move` | engine-read passive | moves 6 | 1: engine/Wave7Lows3.test.ts | engine/Wave7Lows3.test.ts (power-trick) |
| `substitute_move` | engine-read passive | moves 2 | 2: engine/MoveConditions.test.ts | engine/Wave5Leftovers.test.ts (substitute) |
| `heal` | engine-read passive | moves 1 | 2: engine/AbilitiesBacklog.test.ts | engine/MoveConditions.test.ts (roost) |
| `count_fallen_allies` | handler: actions/abilities.ts | abilities 1 | 1: engine/Wave4Abilities.test.ts | engine/Wave4Abilities.test.ts (supreme-overlord) |
| `change_form` | handler: actions/abilities.ts | abilities 40, moves 2 | 7: engine/AbilitiesAHBacklog.test.ts | engine/BattleStatePersistence.test.ts (disguise) |
| `copy_ability` | handler: actions/abilities.ts | abilities 1 | 1: engine/homebrewParity.test.ts | engine/homebrewParity.test.ts (trace) |
| `display_badge` | handler: actions/abilities.ts | statuses 28, abilities 26, moves 11, items 3, weather 2, terrain 1, hazards 1 | 7: engine/CampaignHomebrewIntegration.test.ts | engine/AbilityHooks.test.ts (battle-bond) |
| `imposter_transform` | handler: actions/abilities.ts | abilities 1 | 1: engine/Wave5Leftovers.test.ts | engine/Wave5Leftovers.test.ts (imposter) |
| `forewarn_reveal` | handler: actions/abilities.ts | abilities 1 | 1: engine/Wave7Lows2.test.ts | engine/Wave7Lows2.test.ts (forewarn) |
| `anticipation_shudder` | handler: actions/abilities.ts | abilities 1 | 2: engine/AbilitiesAHBacklog.test.ts | engine/Wave7Lows2.test.ts (anticipation) |
| `truant_alternate` | handler: actions/abilities.ts | abilities 1 | **none** | engine/Wave5Close.test.ts (truant) |
| `spread_ability` | handler: actions/abilities.ts | abilities 3 | **none** | engine/AbilityHooks.test.ts (lingering-aroma) |
| `transform` | handler: actions/abilities.ts | moves 1 | 2: engine/Wave5Close.test.ts | engine/Wave5Close.test.ts (transform) |
| `set_ability` | handler: actions/abilities.ts | moves 6, abilities 2 | 2: engine/Wave5Close.test.ts | engine/Wave7Lows.test.ts (power-of-alchemy) |
| `set_type` | handler: actions/abilities.ts | moves 6 | 2: engine/Wave5Close.test.ts | engine/Wave5Close.test.ts (soak) |
| `deal_damage` | handler: actions/damage.ts | ps_moves 12, statuses 10, abilities 6, moves 6, items 5, hazards 4, weather 2, side_conditions 1 | 18: components/organisms/DynamicRuleBuilder.test.tsx | engine/Wave5Leftovers.test.ts (aftermath) |
| `restore_hp` | handler: actions/damage.ts | items 23, moves 21, ps_moves 19, abilities 4, side_conditions 3, statuses 2, terrain 1 | 10: engine/BagItems.test.ts | engine/Wave7Lows.test.ts (cheek-pouch) |
| `damage_on_ko` | handler: actions/damage.ts | abilities 1 | 1: engine/Wave7Lows4.test.ts | engine/Wave7Lows4.test.ts (innards-out) |
| `heal_percent` | handler: actions/damage.ts | abilities 3 | **none** | engine/DamageModifierScoping.test.ts (dry-skin) |
| `damage_shield` | handler: actions/damage.ts | abilities 2 | 3: engine/AbilitiesAHBacklog.test.ts | engine/BattleStatePersistence.test.ts (disguise) |
| `confusion_self_damage` | handler: actions/damage.ts | statuses 2 | **none** | components/organisms/PokemonCombatCard.test.tsx (confused) |
| `leech_hp` | handler: actions/damage.ts | statuses 1 | **none** | engine/MoveVolatiles.test.ts (leech seed) |
| `revive` | handler: actions/damage.ts | items 3 | 2: engine/BagItems.test.ts | engine/BagItems.test.ts (revive) |
| `split_hp` | handler: actions/damage.ts | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (pain-split) |
| `set_weather` | handler: actions/field.ts | abilities 10, ps_moves 6 | 3: engine/FieldDuration.test.ts | engine/FieldDuration.test.ts (drizzle) |
| `set_terrain` | handler: actions/field.ts | abilities 7, ps_moves 4, moves 3 | 1: engine/Wave7Lows.test.ts | engine/FieldDuration.test.ts (electric-surge) |
| `set_room` | handler: actions/field.ts | ps_moves 3 | 1: engine/FieldDuration.test.ts | **none found** |
| `add_hazard` | handler: actions/field.ts | abilities 1 | 1: engine/Wave7Lows.test.ts | engine/Wave7Lows.test.ts (toxic-debris) |
| `remove_hazards` | handler: actions/field.ts | moves 4, hazards 1 | **none** | engine/ShowdownMoveData.test.ts (rapid-spin) |
| `set_side_condition` | handler: actions/field.ts | moves 12, ps_moves 9, items 1 | 2: engine/Wave5Close.test.ts | engine/Wave5Close.test.ts (wish) |
| `remove_side_conditions` | handler: actions/field.ts | moves 4, abilities 1 | 1: engine/Wave5Close.test.ts | engine/Wave7Lows.test.ts (screen-cleaner) |
| `swap_side_conditions` | handler: actions/field.ts | moves 1 | **none** | **none found** |
| `consume_held_item` | handler: actions/items.ts | items 67 | 6: engine/StatusAliases.test.ts | engine/Wave6HeldItems.test.ts (normal-gem) |
| `frisk_opponents` | handler: actions/items.ts | abilities 1 | 1: engine/HomebrewProperties.test.ts | engine/SwitchInAbilities.test.ts (frisk) |
| `pickpocket_steal` | handler: actions/items.ts | moves 8, abilities 2, items 1 | 3: engine/HomebrewProperties.test.ts | engine/AbilityHooks.test.ts (magician) |
| `take_used_item` | handler: actions/items.ts | abilities 1 | 1: engine/homebrewParity.test.ts | engine/Wave7Lows4.test.ts (pickup) |
| `eat_berry_later` | handler: actions/items.ts | abilities 1 | 1: engine/homebrewParity.test.ts | engine/homebrewParity.test.ts (cud-chew) |
| `eat_berry` | handler: actions/items.ts | moves 2 | 2: engine/Wave5Close.test.ts | engine/Wave7Lows3.test.ts (stuff-cheeks) |
| `fling_item` | handler: actions/items.ts | moves 1 | 1: engine/Wave5Close.test.ts | engine/Wave5Close.test.ts (fling) |
| `restore_item` | handler: actions/items.ts | abilities 2, moves 1 | 2: engine/Wave6MoveHandlers.test.ts | engine/rolls.test.ts (harvest) |
| `disable_move` | handler: actions/moves.ts | abilities 1 | 1: engine/AllyStatusImmunity.test.ts | components/organisms/battle/TrainerBattlePanel.test.tsx (cursed-body) |
| `block_move` | handler: actions/moves.ts | abilities 5, weather 2, side_conditions 1 | 1: engine/HomebrewProperties.test.ts | engine/MoldBreaker.test.ts (armor-tail) |
| `skip_turn` | handler: actions/moves.ts | statuses 15 | 1: engine/battleSetup.test.ts | engine/Flinch.test.ts (flinched) |
| `deduct_pp` | handler: actions/moves.ts | moves 2 | 1: engine/Wave6MoveHandlers.test.ts | engine/AbilityHooks.test.ts (spite) |
| `copy_last_move` | handler: actions/moves.ts | moves 2 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave5Leftovers.test.ts (mimic) |
| `lock_on` | handler: actions/moves.ts | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (lock-on) |
| `restore_pp` | handler: actions/moves.ts | items 5, side_conditions 1 | 3: engine/BagItems.test.ts | engine/Wave7Lows2.test.ts (leppa-berry) |
| `modify_stat` | handler: actions/stats.ts | ps_moves 222, abilities 47, moves 26, items 25, statuses 6, hazards 1 | 19: components/organisms/DynamicRuleBuilder.test.tsx | engine/AbilitiesBacklog.test.ts (anger-point) |
| `restore_lowered_stats` | handler: actions/stats.ts | items 2 | **none** | engine/MechanicsFidelity.test.ts (white-herb) |
| `download_boost` | handler: actions/stats.ts | abilities 1 | 1: engine/HomebrewProperties.test.ts | engine/SwitchInAbilities.test.ts (download) |
| `copy_ally_stat_stages` | handler: actions/stats.ts | abilities 1 | 2: engine/HomebrewProperties.test.ts | engine/Wave7Lows4.test.ts (costar) |
| `reset_stat_stages` | handler: actions/stats.ts | moves 2, abilities 1 | 2: engine/AbilitiesAHBacklog.test.ts | engine/Wave7Lows2.test.ts (curious-medicine) |
| `boost_highest_stat` | handler: actions/stats.ts | abilities 1 | 3: engine/AbilitiesAHBacklog.test.ts | engine/Wave7Lows.test.ts (beast-boost) |
| `moody_trigger` | handler: actions/stats.ts | abilities 1 | **none** | engine/rolls.test.ts (moody) |
| `average_stats` | handler: actions/stats.ts | moves 2 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (guard-split) |
| `copy_stat_stages` | handler: actions/stats.ts | moves 1 | 2: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (psych-up) |
| `invert_stat_stages` | handler: actions/stats.ts | moves 1 | 1: engine/Wave6MoveHandlers.test.ts | engine/Wave6MoveHandlers.test.ts (topsy-turvy) |
| `modify_weight` | handler: actions/stats.ts | abilities 2, items 1, moves 1 | 1: engine/Wave6PowerAndWeight.test.ts | engine/Wave6PowerAndWeight.test.ts (heavy-metal) |
| `boost_random_stat` | handler: actions/stats.ts | items 1, moves 1 | 2: engine/MoveConditions.test.ts | engine/MoveConditions.test.ts (starf-berry) |
| `apply_status` | handler: actions/status.ts | ps_moves 171, moves 39, items 16, abilities 15, statuses 3, hazards 2 | 27: engine/AbilityHooks.test.ts | engine/Wave5Close.test.ts (commander) |
| `cure_status` | handler: actions/status.ts | items 41, moves 18, statuses 8, abilities 7, side_conditions 2 | 11: engine/BagItems.test.ts | engine/Wave5Close.test.ts (commander) |
| `choice_lock` | property (propertyActions.ts) | items 3, abilities 1 | 3: engine/AbilitiesBacklog.test.ts | engine/homebrewParity.test.ts (gorilla-tactics) |
| `immunity` | property (propertyActions.ts) | abilities 45, items 3 | 9: engine/AbilitiesBacklog.test.ts | engine/Wave7Lows2.test.ts (aroma-veil) |
| `survive_fatal_hit` | property (propertyActions.ts) | items 2, abilities 1, statuses 1 | 6: engine/CombatantProperties.test.ts | engine/SturdyFocusSash.test.ts (sturdy) |
| `bounce_reflectable` | property (propertyActions.ts) | abilities 1, statuses 1 | 1: engine/MagicBounce.test.ts | engine/MagicBounce.test.ts (magic-bounce) |
| `ohko_immunity` | property (propertyActions.ts) | statuses 2, abilities 1 | 1: engine/SturdyFocusSash.test.ts | engine/SturdyFocusSash.test.ts (sturdy) |
| `bypass_abilities` | property (propertyActions.ts) | abilities 4, moves 3 | 5: engine/AbilitiesBacklog.test.ts | engine/SturdyFocusSash.test.ts (mold-breaker) |
| `prevents_contact` | property (propertyActions.ts) | items 2, abilities 1 | 1: engine/ContactRecoil.test.ts | engine/ContactRecoil.test.ts (long-reach) |
| `absorb_damage` | property (propertyActions.ts) | abilities 11 | 5: engine/AbsorbAbilities.test.ts | engine/DamageModifierScoping.test.ts (dry-skin) |
| `suppress_weather` | property (propertyActions.ts) | abilities 2 | 3: engine/HomebrewProperties.test.ts | engine/WeatherSuppressionSelfDrops.test.ts (air-lock) |
| `wonder_guard_shield` | property (propertyActions.ts) | **none** | 1: engine/CombatantProperties.test.ts | n/a |
| `shield_dust_effect` | property (propertyActions.ts) | abilities 1, items 1 | 2: engine/HomebrewProperties.test.ts | engine/MoveSecondaryEffects.test.ts (shield-dust) |
| `shadow_tag_trap` | property (propertyActions.ts) | abilities 1 | 1: engine/homebrewParity.test.ts | engine/Wave7Lows4.test.ts (shadow-tag) |
| `intimidate_boost` | property (propertyActions.ts) | abilities 1 | **none** | engine/SwitchInAbilities.test.ts (guard-dog) |
| `multiply_damage` | property (propertyActions.ts) | items 75, abilities 53, side_conditions 8, moves 6, weather 5, statuses 3 | 6: engine/AbilitiesBacklog.test.ts | engine/DamageModifierScoping.test.ts (aerilate) |
| `type_change_on_move_use` | property (propertyActions.ts) | abilities 2 | 2: engine/HomebrewProperties.test.ts | engine/Wave7Lows4.test.ts (libero) |
| `skip_every_other_turn` | property (propertyActions.ts) | **none** | 2: engine/HomebrewProperties.test.ts | n/a |
| `comatose_status_treatment` | property (propertyActions.ts) | abilities 1 | 1: engine/HomebrewProperties.test.ts | engine/Wave5Leftovers.test.ts (comatose) |
| `multi_hit_parental_bond` | property (propertyActions.ts) | abilities 1 | 1: engine/Wave5Leftovers.test.ts | engine/Wave5Leftovers.test.ts (parental-bond) |
| `perish_body_contact_trigger` | property (propertyActions.ts) | abilities 1 | 1: engine/HomebrewProperties.test.ts | engine/BadgeOnlyAbilities.test.ts (perish-body) |
| `illusion_on_entry` | property (propertyActions.ts) | abilities 1 | 1: engine/HomebrewProperties.test.ts | engine/Wave7Lows.test.ts (illusion) |
| `type_changes_with_terrain` | property (propertyActions.ts) | abilities 1 | 1: engine/Wave5Leftovers.test.ts | engine/Wave5Leftovers.test.ts (mimicry) |
| `multiply_stat_stages` | property (propertyActions.ts) | abilities 2 | 2: engine/MechanicsFidelity.test.ts | engine/runRules.test.ts (contrary) |
| `modify_status_damage` | property (propertyActions.ts) | abilities 1 | 1: engine/AbilitiesBacklog.test.ts | engine/AbilitiesBacklog.test.ts (heatproof) |
| `ignore_status_effect` | property (propertyActions.ts) | abilities 2 | 2: engine/Wave7Lows4.test.ts | engine/DamageCalculator.test.ts (guts) |
| `poison_heal` | property (propertyActions.ts) | abilities 1 | **none** | engine/StatusAliases.test.ts (poison-heal) |
| `soundproof_immunity` | property (propertyActions.ts) | abilities 1 | **none** | engine/MoveConditions.test.ts (soundproof) |
| `color_change_on_hit` | property (propertyActions.ts) | abilities 1 | 2: engine/HomebrewProperties.test.ts | engine/Wave7Lows.test.ts (color-change) |
| `suction_cups_anchored` | property (propertyActions.ts) | abilities 2 | 1: engine/homebrewParity.test.ts | engine/SwitchInAbilities.test.ts (guard-dog) |
| `block_forced_switch` | property (propertyActions.ts) | abilities 1, statuses 1 | 1: engine/AbilitiesBacklog.test.ts | engine/SwitchInAbilities.test.ts (guard-dog) |
| `choice_lock` | property (propertyActions.ts) | items 3, abilities 1 | 3: engine/AbilitiesBacklog.test.ts | engine/homebrewParity.test.ts (gorilla-tactics) |
| `modify_stab_multiplier` | property (propertyActions.ts) | abilities 1 | **none** | engine/DamageCalculator.test.ts (adaptability) |
| `block_berry_consumption` | property (propertyActions.ts) | **none** | 1: engine/Wave5Leftovers.test.ts | n/a |
| `bulletproof_immunity` | property (propertyActions.ts) | **none** | **none** | n/a |
| `convert_move_type` | property (propertyActions.ts) | moves 42, abilities 7 | 2: engine/AbilitiesBacklog.test.ts | engine/DamageModifierScoping.test.ts (aerilate) |
| `apply_aura` | property (propertyActions.ts) | abilities 2 | 2: engine/Wave7Lows2.test.ts | engine/Wave7Lows2.test.ts (dark-aura) |
| `aura_break` | property (propertyActions.ts) | abilities 1 | 2: engine/AbilitiesBacklog.test.ts | engine/homebrewParity.test.ts (aura-break) |
| `stat_aura` | property (propertyActions.ts) | abilities 4 | 1: utils/abilityProperties.test.ts | engine/AbilitiesBacklog.test.ts (beads-of-ruin) |
