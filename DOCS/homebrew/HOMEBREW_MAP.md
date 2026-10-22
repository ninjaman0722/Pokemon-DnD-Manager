# Homebrew map: how every homebrew piece connects (Oct 22, 2026)

Traced read-only from the code at `9492480` (main). Every edge below cites `file:line` from that commit; line numbers drift, so
re-grep before acting on one. Companion files: [COVERAGE.md](COVERAGE.md) (entity × capability and RuleDictionary test
coverage) and [GAPS.md](GAPS.md) (the blanks, ranked). Rendered SVGs: [diagrams/](diagrams/).

**Naming.** Paths, files and ids below are TODAY's code names. The tab rename Kendon decided (it runs after this map)
is the "New name" column, so the map survives it.

## 1. The entities

Every homebrew editor except the Bestiary uses `useHomebrewWorkspace` (`hooks/useHomebrewWorkspace.ts:28`) and the
`HomebrewWorkspace` organism. They save with `saveCustom` (`firebase/db.ts:198`, via `useHomebrewWorkspace.ts:96`), list
with `getCustomList` (`db.ts:204`, via `:40`) and delete with `deleteCustom` (`db.ts:210`, via `:109`). Each document lives
in `campaigns/{campaignId}/custom_<kind>/{docId}`. The docId is the name lowercased with whitespace turned into `-`
(`db.ts:199`), and it overwrites the document's `id` field (`db.ts:200`).

`useHomebrewSync(roomId)` (`hooks/useHomebrewSync.ts:29`) is mounted only by the DM battle page (`pages/DMBattlePage.tsx:63`;
the session id is the campaign id, `DMBattlePage.tsx:72`). It mirrors each collection into a module-level registry,
**keyed by the lowercased name with its spaces kept** (`useHomebrewSync.ts:56`). A campaign entry named like an official one
replaces it while the page is open, and the official entry is put back afterwards (`:41-77`).

| Entity | Today's code name (file) | Today's UI label (tab → sub-tab) | New name | Firestore collection | Save / load | In-memory registry (sync line) | Engine readers |
|---|---|---|---|---|---|---|---|
| Species (with forms, transformations, evolutions, learnset, tags) | `Bestiary/PokemonEditor.tsx` + `steps/Step1-5*.tsx`, list `BestiaryDashboard.tsx` | Bestiary | Pokédex | `custom_pokemon` | `saveCustom` `PokemonEditor.tsx:119`; `getCustomList` `BestiaryDashboard.tsx:22`, `deleteCustom` `:43`; read through `getCachedCustomPokemonList` `utils/pokeApi/cache.ts:20` | **none.** Copied onto each new Pokémon instance by `fetchPokemonData` (`utils/pokeApi/pokemon.ts:175-245`) | instance fields: types (`TypeDictionary.ts:42`), `transformations` (`transformations.ts:55-58`), `tags` (`pokedex.ts:55`), `nfe` (`pokedex.ts:49`), weight; learnset `pokemon.ts:362`; evolutions `pokeApi/evolution.ts:132-142, :310-317, :371` |
| Ability | `Spellbook/AbilityForge.tsx` | Spellbook → Ability Forge | Abilities | `custom_abilities` | workspace (`AbilityForge.tsx:99`); also `useCustomAbilities` `hooks/useCustomAbilities.ts:10`; `fetchAbilityData` `pokemon.ts:11` | `AbilityMechanics` (`:80`) **and** `combatant.custom_ability` from `buildCombatants` (`engine/battleSetup.ts:131-147`) | `getAbilityTriggers` `rules/triggers.ts:37-42` (custom_ability first, then `AbilityMechanics[ability_id]`) |
| Move | `Spellbook/MoveForge.tsx` | Spellbook → Move Forge | Moves | `custom_moves` | workspace (`MoveForge.tsx:184`); `fetchMoveData` `utils/pokeApi/moves.ts:28-57` (`custom: true`, own `triggers`, flags, crit, stall, breaksProtect) into `moves_details` | `MoveMechanics` (`:87`) **and** `moves_details[move].triggers` | `RuleEvaluator.ts:458` (on_attack_hit / on_after_move), `turn/hitSteps.ts:399` (on_try_hit), `damageModifiers.ts:323`, `accuracy.ts:19`, `TurnShared.ts:61`, `CombatantProperties.ts:418, :520`, `battleSetup.ts:265, :462`, `immunity.ts:365` |
| Held item | `homebrew/ItemForge.tsx` | Armory | Items | `custom_items` | workspace (`ItemForge.tsx:73`); `fetchItemData` `utils/pokeApi/items.ts:30` | `ItemMechanics` (`:81`) | `getItemTriggers` `rules/triggers.ts:48-72` (`ItemMechanics[held_item_id.toLowerCase()]`) |
| Bag item | same document (`on_bag_use` rules) | Armory | Items | `custom_items` | as above | `ItemMechanics` | `bagItemRules` `engine/bagItems.ts:18-22` (tries the key, `-`→space and space→`-`), `runBagItem` `:78` |
| Poké Ball | same document (`on_catch_attempt` rules; `BallCatchFields` molecule, `ItemForge.tsx:155-159`) | Armory → "Poké Ball catch data" | Items | `custom_items` | as above | `ItemMechanics` | `catchRules` / `ballCatch` `engine/catching.ts:24-31, :48` |
| Type | `Spellbook/TypeForge.tsx` | Spellbook → Type Forge | Types | `custom_types` | workspace (`TypeForge.tsx:60`); `fetchTypes` `pokemon.ts:148`; colours `TurnResolutionModal.tsx:66` | `TypeEffectiveness` via `toTypeRelation` (`:18-27, :88`) | `getTypeMultiplier` `TypeDictionary.ts:42-106` (both directions), status immunities `immunity.ts:330` |
| Status condition | `Rulebook/ConditionClinic.tsx` (+ `molecules/StatusDurationFields.tsx`) | Rulebook → Condition Clinic | Status | `custom_conditions` | workspace (`ConditionClinic.tsx:45`) | `StatusMechanics` (`:82`) and `CustomStatusDurations` (`:84`) | `statusRules` `rules/ruleHelpers.ts:98-101`, `statusDuration` `:94`, `statusTriggers` `triggers.ts:45` |
| Weather / terrain / room | `homebrew/EnvironmentForge.tsx` kind `environments` (`type` routes it) | World (also Rulebook → Environment Forge) | Field | `custom_environments` | workspace (`EnvironmentForge.tsx:49`); `Step1Settings.tsx:50` lists names | `WeatherMechanics` / `TerrainMechanics` / `RoomMechanics` (own listener `:93-133`) | `fieldRules` `CombatantProperties.ts:44-53`; `turn/residuals.ts:131, :137`; `weatherRuleChain` `ruleHelpers.ts:144` |
| Entry hazard | `EnvironmentForge.tsx` kind `hazards` | World → Entry Hazard | Field | `custom_hazards` | workspace; `Step1Settings.tsx:51` | `HazardMechanics` (`:86`) | `TurnShared.ts:595-610` (on_enter_field) |
| Side condition | `EnvironmentForge.tsx` kind `side_conditions` | World → Side Condition | Field | `custom_side_conditions` | workspace | `SideConditionMechanics` (`:85`) | `sideConditionRules` `data/fields.ts:646`; `TurnShared.ts:614-620` (slot conditions); `residuals.ts:241` |
| Trainer skill | `Rulebook/TrainerSkillTree.tsx` | Rulebook → Trainer Skill Tree | Trainers ("Trainer Skills") | `custom_skills` | workspace (`TrainerSkillTree.tsx:41`) | `TrainerSkillMechanics` (`:89`; `data/skills.ts:1` is empty) | `perkRules` `CombatantProperties.ts:41`; `turn/turnState.ts:99-106`; `residuals.ts:124`; `RuleEvaluator.ts:398` — all through `combatant.active_perks` (`battleSetup.ts:144`), **which nothing in the UI writes** (only `useTrainerManager.ts:120` sets `[]`) |
| Campaign moderation (not battle) | Compendium moderation panel | Compendium | (unchanged) | fields on `campaigns/{id}`: `blacklist`, `spawnRarities`, `biomeOverrides`, `itemEconomics`, `moveRestraints` | `db.ts:214-268` | none | none (UI only) |

Twelve battle entity kinds sit in ten collections (items, bag items and balls share `custom_items`). Firestore security: one
DM-only wildcard over the campaign's subcollections (`firestore.rules:67-70`, `match /{subcollection}/{docId}`: read if
signed in, write if `isCampaignDM`; CLEANUP_PLAN 3.11).

Editors with a rule builder (`organisms/DynamicRuleBuilder.tsx`): Ability, Move, Item, Condition Clinic, Environment
(all three kinds) and Trainer Skill Tree. The Type Forge and the Bestiary have none. The builder offers **every** event,
condition and action to every editor (`DynamicRuleBuilder.tsx:339-508`); nothing filters by entity.

## 2. Diagrams

### (a) Entity relationships

How each entity points at another. Every reference is a **name string**, never a document id, and none is checked when the
target is deleted or renamed (details: section 4).

```mermaid
erDiagram
    SPECIES ||--o{ ABILITY : "abilities[] (display name)"
    SPECIES ||--o{ MOVE : "learnset levelUp/machine/egg/tutor (names)"
    SPECIES }o--|{ TYPE : "types[] (names, max 3)"
    SPECIES ||--o{ SPECIES : "evolutions[].target_species, pre_evolution (names)"
    SPECIES ||--o{ TRANSFORMATION : "transformations[] (kind mega/primal/signature/item)"
    TRANSFORMATION }o--|| SPECIES : "into (homebrew species name)"
    TRANSFORMATION }o--o| ITEM : "item (Mega Stone etc., name)"
    TRANSFORMATION }o--o| MOVE : "move (Dragon Ascent style, name)"
    SPECIES ||--o{ TAG : "tags[] (check_species_tag)"
    POKEMON_INSTANCE }o--|| SPECIES : "name / species_id (copied at creation)"
    POKEMON_INSTANCE }o--o| ABILITY : "ability_id (name)"
    POKEMON_INSTANCE }o--o| ITEM : "held_item_id (slug)"
    POKEMON_INSTANCE }o--o{ MOVE : "moveset[] (names)"
    POKEMON_INSTANCE }o--o{ STATUS : "status_conditions[].type"
    TRAINER ||--o{ POKEMON_INSTANCE : "owner_id"
    TRAINER }o--o{ TRAINER_SKILL : "active_perks[] (names; no UI writes it)"
    TRAINER }o--o{ ITEM : "inventory keys (slug)"
    MOVE }o--|| TYPE : "type (display name)"
    MOVE ||--o{ RULE : "triggers[]"
    ABILITY ||--o{ RULE : "triggers[]"
    ITEM ||--o{ RULE : "triggers[] (held, on_bag_use, on_catch_attempt)"
    STATUS ||--o{ RULE : "triggers[] + duration"
    FIELD_EFFECT ||--o{ RULE : "triggers[] (weather/terrain/room)"
    HAZARD ||--o{ RULE : "triggers[]"
    SIDE_CONDITION ||--o{ RULE : "triggers[]"
    TRAINER_SKILL ||--o{ RULE : "triggers[]"
    TYPE }o--o{ TYPE : "weak_to/resistant_to/immune_to + offensive lists (official 18 only)"
    TYPE }o--o{ STATUS : "status_immunities (5 majors offered)"
    RULE }o--o{ STATUS : "apply_status / cure_status / check_status (name)"
    RULE }o--o{ FIELD_EFFECT : "set_weather / set_terrain / set_room, check_weather (name)"
    RULE }o--o{ SIDE_CONDITION : "set_side_condition / check_side_condition (name)"
    RULE }o--o{ HAZARD : "add_hazard / remove_hazards / check_hazard (name)"
    RULE }o--o{ SPECIES : "change_form species_id, check_species (name)"
    RULE }o--o{ ABILITY : "check_ability, copy/swap ability (id)"
    RULE }o--o{ ITEM : "check_held_item, give/steal item (name)"
```

### (b) Data flow, one lane per entity

Editor → Firestore → load or sync → registry → engine.

```mermaid
flowchart LR
  subgraph L1["Species"]
    s1["PokemonEditor.tsx:119<br/>saveCustom"] --> s2[("custom_pokemon")] --> s3["getCachedCustomPokemonList<br/>cache.ts:20"] --> s4["fetchPokemonData<br/>pokemon.ts:175-245<br/>copies onto the instance"] --> s5["pokemon_instances doc"] --> s6["buildCombatants<br/>battleSetup.ts:109"]
  end
  subgraph L2["Ability"]
    a1["AbilityForge.tsx:99"] --> a2[("custom_abilities")]
    a2 --> a3["useHomebrewSync :80"] --> a4["AbilityMechanics<br/>(lowercased name)"]
    a2 --> a5["useCustomAbilities :10"] --> a6["custom_ability<br/>battleSetup.ts:131-147"]
    a4 --> a7["getAbilityTriggers<br/>triggers.ts:37"]
    a6 --> a7
  end
  subgraph L3["Move"]
    m1["MoveForge.tsx:184"] --> m2[("custom_moves")]
    m2 --> m3["useHomebrewSync :87"] --> m4["MoveMechanics<br/>(lowercased name)"]
    m2 --> m5["fetchMoveData moves.ts:28<br/>custom:true + triggers"] --> m6["moves_details<br/>(useMoveDetails)"]
    m4 --> m7["damageModifiers.ts:323 etc.<br/>MoveMechanics[slug] + move.triggers"]
    m6 --> m7
    m6 --> m8["RuleEvaluator.ts:458<br/>hitSteps.ts:399"]
  end
  subgraph L4["Item / bag item / ball"]
    i1["ItemForge.tsx:73"] --> i2[("custom_items")] --> i3["useHomebrewSync :81"] --> i4["ItemMechanics<br/>(lowercased name)"]
    i4 --> i5["getItemTriggers triggers.ts:69<br/>held_item_id slug"]
    i4 --> i6["bagItemRules bagItems.ts:18"]
    i4 --> i7["ballCatch catching.ts:24"]
  end
  subgraph L5["Type"]
    t1["TypeForge.tsx:60"] --> t2[("custom_types")] --> t3["useHomebrewSync :88<br/>toTypeRelation"] --> t4["TypeEffectiveness"] --> t5["getTypeMultiplier :42<br/>immunity.ts:330"]
  end
  subgraph L6["Status"]
    c1["ConditionClinic.tsx:45"] --> c2[("custom_conditions")] --> c3["useHomebrewSync :82, :84"]
    c3 --> c4["StatusMechanics"] --> c6["statusRules ruleHelpers.ts:98"]
    c3 --> c5["CustomStatusDurations"] --> c7["statusDuration ruleHelpers.ts:94"]
  end
  subgraph L7["Weather / terrain / room"]
    e1["EnvironmentForge.tsx:49"] --> e2[("custom_environments")] --> e3["useHomebrewSync :93-133<br/>routed by type"] --> e4["Weather / Terrain / RoomMechanics"] --> e5["fieldRules CP.ts:44<br/>residuals.ts:131, :137"]
  end
  subgraph L8["Hazard"]
    h1["EnvironmentForge (hazards)"] --> h2[("custom_hazards")] --> h3["useHomebrewSync :86"] --> h4["HazardMechanics"] --> h5["TurnShared.ts:600<br/>on switch-in"]
  end
  subgraph L9["Side condition"]
    d1["EnvironmentForge (side_conditions)"] --> d2[("custom_side_conditions")] --> d3["useHomebrewSync :85"] --> d4["SideConditionMechanics"] --> d5["sideConditionRules fields.ts:646<br/>TurnShared.ts:616, residuals.ts:241"]
  end
  subgraph L10["Trainer skill"]
    k1["TrainerSkillTree.tsx:41"] --> k2[("custom_skills")] --> k3["useHomebrewSync :89"] --> k4["TrainerSkillMechanics"] --> k6["perkRules CP.ts:41<br/>turnState.ts:99, residuals.ts:124"]
    k5["trainer.active_perks<br/>NO UI WRITES IT"] -.-> k7["combatant.active_perks<br/>battleSetup.ts:144"] -.-> k6
  end
```

### (c) The rule system and its hook points in a turn

A rule is `{ event, conditions[], actions[] }` (`rules/ruleBasics.ts`). The evaluator runs it in one of two ways. `runRules`
runs one rule list for one owner and applies each rule before it checks the next. `broadcastBattleEvent` gathers every
active combatant's `ownedRules` and the move's own triggers, then evaluates them all before applying
(`RuleEvaluator.ts:396-470`). A third way is a passive property: a `passive` rule is never "run". Its actions are read as
properties by `checkDynamicProperty` / `getHolderPassives` / `getDamageModifiers`.

```mermaid
flowchart TB
  subgraph SRC["Rule sources (the entity owning the rule)"]
    A["Ability<br/>getAbilityTriggers"]
    I["Held item<br/>getItemTriggers"]
    P["Trainer skill<br/>perkRules (active_perks)"]
    S["Status<br/>statusRules"]
    M["Move<br/>move.triggers + MoveMechanics<br/>+ ShowdownMoveRules (official)"]
    F["Weather / terrain / room<br/>fieldRules"]
    H["Hazard<br/>HazardMechanics"]
    SC["Side condition<br/>sideConditionRules"]
  end
  RULE["Rule = event + conditions + actions<br/>ruleBasics.ts"]
  A & I & P & S & M & F & H & SC --> RULE
  RULE --> EV{"event"}
  EV -->|"passive"| PROP["property read<br/>checkDynamicProperty / providedParams<br/>CombatantProperties.ts:310-330<br/>getDamageModifiers damageModifiers.ts:269"]
  EV -->|"one owner"| RR["runRules"]
  EV -->|"everyone on the field"| BC["broadcastBattleEvent<br/>ownedRules RuleEvaluator.ts:396"]
  RR & BC --> COND["conditions: CONDITION_CHECKS<br/>conditions.ts:102 (59 ids; unknown id fails closed)"]
  COND --> ACT["actions: ACTION_HANDLERS<br/>RuleEvaluator.ts:57 = actions/damage, status, stats,<br/>items, field, abilities, moves (58 handlers)"]
  ACT --> APPLY["applyRuleResult / applyRuleUpdates<br/>HP, statuses, stages, field, logs"]
  PROP --> ENG["engine steps: priority, accuracy, immunity,<br/>damage, speed, switching"]
```

Hook points, in turn order. Each box gives the event ids and the rule sources the engine actually reads for that event
(A ability, I item, P trainer skill, S status, M move, F field, H hazard, SC side condition).

```mermaid
flowchart TB
  START["Battle start / switch-in<br/>on_enter_field: A (TurnResolver.ts:93), A+I+P broadcast (TurnShared.ts:643),<br/>H (TurnShared.ts:608), SC slot conditions (TurnShared.ts:620)<br/>on_side_condition_start: A only (turnActions.ts:344)"]
  TS["Turn start (turnState.ts)<br/>on_turn_start: A+I (:95), P (:103)<br/>on_weather_change: A only (:158)<br/>on_update: A+I (:169)<br/>on_form_shift: A+I+P broadcast (TurnShared.ts:205)"]
  ORD["Order: passive modify_priority / moves_last<br/>turnPlan.ts, turnOrder.ts"]
  BAG["Bag / catch bracket<br/>on_bag_use: I (bagItems.ts:78)<br/>on_catch_attempt: I (catching.ts:24)"]
  BM["Before the move<br/>on_before_move: S (TurnImmobilization.ts:118)<br/>on_flinch: A only (:126)<br/>on_before_move_execution: A+I (:59), A+I+P broadcast (hitSteps.ts:104)<br/>on_using_move: A only (movePreparation.ts:352)"]
  HIT["Hit steps<br/>on_try_hit: M (hitSteps.ts:399)<br/>on_protect_hit: S (hitSteps.ts:290)<br/>passive immunities and accuracy (immunity.ts, accuracy.ts)"]
  DMG["Damage<br/>passive multiply_base_power / multiply_damage by step<br/>on_damage_calculation: A+I+S (damageModifiers.ts:308)"]
  ONHIT["On hit<br/>on_attack_hit: A+I+P+S broadcast + M (afterHit.ts:244, RuleEvaluator.ts:458)<br/>on_damage_taken: A+I+P (moveDamage.ts:201)<br/>on_hit_taken: S (afterHit.ts:72), A (:82)<br/>on_hp_drops_below: A+I (TurnShared.ts:299-380)<br/>on_stat_drop: A (:407), I (:419)<br/>on_eat_berry: A only (:261)"]
  AFTER["After the move<br/>on_after_move: A+I+P + M (afterMove.ts:59)<br/>on_foe_ko: A only (TurnShared.ts:769)<br/>on_fainting: A+I+P (:786)<br/>on_ally_faint: A+I+P (:738)"]
  SW["Switch out / in<br/>on_switch_out: A+I+P (turnActions.ts:189)<br/>then on_enter_field (top box)"]
  END["End of turn residuals (residuals.ts)<br/>on_turn_end: I (:119), P (:125), F weather (:131), F terrain (:137),<br/>A (:143), S (:166), SC (:241). Rooms and hazards: none"]
  NEVER["on_healing: offered by the builder, read nowhere"]
  START --> TS --> ORD --> BAG --> BM --> HIT --> DMG --> ONHIT --> AFTER --> SW --> END
```

### (d) Coverage at a glance

Green = an engine test drives a homebrew copy through the real path. Amber = homebrew is tested, but only through a shape
production never builds, or only some capabilities are. Red = no homebrew engine test, or the engine ignores the
entity's editor. The full matrix is [COVERAGE.md](COVERAGE.md).

```mermaid
flowchart LR
  classDef ok fill:#1f6f3f,color:#fff,stroke:#0b3
  classDef part fill:#8a6a00,color:#fff,stroke:#c90
  classDef bad fill:#8a1f1f,color:#fff,stroke:#e33
  AB["Ability<br/>homebrewParity, HomebrewProperties"]:::ok
  MV["Move<br/>homebrewParity + 38 files (custom: true)<br/>double-count bug untested"]:::part
  IT["Held item<br/>tests inject custom_held_item,<br/>which production never sets"]:::part
  BG["Bag item<br/>BagItems.test.ts"]:::ok
  BL["Poké Ball<br/>Catching.test.ts"]:::ok
  TY["Type<br/>homebrewParity, CampaignHomebrewIntegration"]:::ok
  ST["Status<br/>homebrewParity, HomebrewFieldAndDurations;<br/>Volatile flag ignored"]:::part
  WE["Weather / terrain<br/>CampaignHomebrewIntegration"]:::part
  RO["Room<br/>no homebrew test"]:::bad
  HZ["Hazard<br/>Hazards.test.ts:66 (type only)"]:::part
  SD["Side condition<br/>HomebrewFieldAndDurations, homebrewParity"]:::ok
  SP["Species<br/>Mega / signature / tags / nfe tested;<br/>evolutions, catch rate untested"]:::part
  SK["Trainer skill<br/>engine test only; nothing assigns it"]:::bad
  SY["useHomebrewSync<br/>useHomebrewSync.test.ts"]:::ok
```

## 3. Rule system facts

- **Dictionary** (`rules/RuleDictionary.ts`): 29 events (`ENGINE_EVENTS :99-136`), 59 conditions (`ENGINE_CONDITIONS
  :142-218`) and 228 actions (`ACTIONS :227-706`). The actions are 58 handlers (`ACTION_HANDLERS`; damage 9, status 2,
  stats 12, items 8, field 8, abilities 12, moves 7), 37 properties (`ENGINE_PROPERTY_ACTIONS`, `rules/propertyActions.ts:9`,
  spread in at `RuleDictionary.ts:705`) and 133 engine-read passives (move and item parameters read by name in engine code).
  `ActionReaders.test.ts` keeps every action read and every handler offered. All 59 condition ids have a check
  (`conditions.ts:102`; `check_is_target` aliases `check_is_defender` at `:601`).
- **Official data enters the same path.** `data/abilities.ts` (315 entries), `items.ts` (277), `MoveMechanics.ts` (400),
  `statuses.ts` (60 entries plus 38 `StatusDurations`), `fields.ts` (13 weathers, 4 terrains, 3 rooms, 4 hazards, 18 side
  conditions) and `ShowdownMoveRules.ts:68` (the rules built at load time for 838 PS moves) are all `Rule[]` in the same
  registries the sync hook writes to. `data/skills.ts` is the one empty registry. The engine reads official and campaign
  rules through the same getters (`triggers.ts`, `statusRules`, `fieldRules`). The flat-flag path homebrew used to take is
  gone (CLEANUP_PLAN 3.1); saved legacy flags are expanded by `LEGACY_FLAG_ABILITIES` / `LEGACY_FLAG_ACTIONS`
  (`triggers.ts:10-34`).
- **Which events an entity can use.** In the editor, every event is offered to every entity. What the engine reads is in
  the hook diagram above. In short:
  - Abilities get 23 of the 29 events (all but on_try_hit, on_bag_use, on_catch_attempt, on_protect_hit, on_before_move
    and on_healing).
  - Held items get 18.
  - Trainer skills get 12: the broadcast events plus passive, on_turn_start and on_turn_end.
  - Statuses get 7: passive, on_turn_end, on_before_move, on_hit_taken, on_protect_hit, on_attack_hit (their own hit
    reactions) and on_damage_calculation.
  - Moves get passive, on_attack_hit, on_after_move and on_try_hit.
  - Weather and terrain get passive and on_turn_end.
  - Rooms get passive only. Hazards get on_enter_field only.
  - Side conditions get passive, on_turn_end and on_enter_field.
  - Balls get on_catch_attempt. Bag items get on_bag_use.

## 4. Cross-references and dangling handling

No editor checks references when an entry is saved, renamed or deleted (`useHomebrewWorkspace.ts:105-116`,
`BestiaryDashboard.tsx:43`). Renaming forks rather than breaks: `saveCustom` keys the doc by the new name (`db.ts:199`), so the
old doc stays and old references still resolve to it. This is true even in the Ability Forge, whose "ID is locked" note
(`AbilityForge.tsx:139-141`) is overwritten by `db.ts:200`.

| From → to | Stored as | Resolved at | If the target is deleted | If renamed |
|---|---|---|---|---|
| species.abilities → ability | display name (`Step4Learnset.tsx:72`) | `pokemon.ts:192-196` → `ability_id`; `battleSetup.ts:131-133` matches id or lowercased name | silent: `getAbilityTriggers` finds no rules (`triggers.ts:40-41`) | fork (old doc kept) |
| species.learnset → move | display names | `pokemon.ts:362-375`, then `fetchMoveData` by name or id (`moves.ts:30`) | falls through to PokéAPI; a 404 shows `MoveLoadError` (handled, CLEANUP 2.11) | fork |
| species.types → type | display names (`Step1Identity.tsx:48`) | `TypeDictionary.ts:62-66` | `console.warn` and the type is skipped (neutral) | fork |
| species.evolutions → species | `target_species` name | `evolution.ts:138-142` | falls back to a PokéAPI sprite URL; no warning | fork |
| species.pre_evolution → species | name | `evolution.ts:315-316` (recursive) | falls to PokéAPI; **a cycle recurses without a guard** | fork |
| species.transformations.into → species | name or id | `transformations.ts:62, :90-104`; prefetch `DMBattlePage.tsx:191-211` | the prefetch logs an error (`:211`); the form has no data | fork |
| species.transformations.item → item | name (`itemId`) | `transformations.ts:137-145` | the toggle is never offered; no warning | fork |
| species.tags → tag | free strings | `check_species_tag` `conditions.ts:512` → `pokedex.ts:55` | n/a | n/a |
| instance.held_item_id → item | **slug** (`AddPokemonModal.tsx:510`, `useInventory.ts:107`, `pokemonUtils.ts:245`) | `triggers.ts:51` against a **lowercased-name** key (`useHomebrewSync.ts:56`) | silent | silent |
| trainer.active_perks → skill | name | `CombatantProperties.ts:42`, `turnState.ts:101` | silent | silent |
| move.type → type | display name (`MoveForge.tsx:236`) | `getTypeMultiplier` | `Unknown attack type` warning, 1× | fork |
| rule apply_status / cure_status / check_status → status | name | `statusRules` (lowercased, then PS id) | the status still lands, with no rules (an inert badge) | fork |
| rule set_weather / set_terrain / set_room → field effect | name | `fieldRules` (lowercased) | the field shows the name, with no rules | fork |
| rule set_side_condition / add_hazard → side condition / hazard | name | `TurnShared.ts:600, :616`, `residuals.ts:241` | inert | fork |
| rule change_form → species | `species_id` / `form_suffix` | `formChange.ts`; prefetch reads **ability** triggers only (`DMBattlePage.tsx:186`) | inert form (no stats) | fork |
| type → type matchups | names; the Type Forge offers only the 18 official types (`TypeForge.tsx:10, :75`) | `TypeDictionary.ts:80-104` | ignored | fork |
| type.status_immunities → status | lowercased names; the forge offers 5 majors (`TypeForge.tsx:15`) | `immunity.ts:330` | ignored | n/a |
| side condition → hazard | none. They are separate stores (`field_effects.<side>SideConditions` vs `<side>Hazards`); a rule links them with add_hazard / remove_hazards | | | |
| item → status cured / form unlocked | cure_status rule (name); a Mega Stone is the species' transformation `item` (above) | | as above | |

## 5. Rendering

The SVGs in `diagrams/` were made with `npx -y @mermaid-js/mermaid-cli` (mmdc) from the `.mmd` sources there, which are
the same blocks as above. Re-render with
`npx -y @mermaid-js/mermaid-cli -i DOCS/homebrew/diagrams/<name>.mmd -o DOCS/homebrew/diagrams/<name>.svg -p <puppeteer.json>`,
where the puppeteer config may point `executablePath` at `/usr/bin/chromium`.
