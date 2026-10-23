# Names to ids: plan and progress

Closes GAPS C2 (renames fork, nothing checks references) and the `species_id`/forms notes under B5d, following
TARGET.md §A and its Decisions. Status per phase is at the bottom; keep it current.

## The id rules (binding)

| Entry | Id | Doc id in `campaigns/{c}/custom_<kind>` | Changes on rename? |
|---|---|---|---|
| Official | its PokéAPI slug (`thunderbolt`, `charizard-mega-x`, `kings-rock`); `registryKey(name)` gives it for every official name we store | none | n/a |
| Homebrew | `hb-` + a Firestore auto-id, lowercased (`hb-3fk2…`), generated once at creation | the id | **never**; `name` is only a label |
| Campaign override of an official entry | the official id | the official id; stores only the fields the DM changed | never |

- A reference is that id. Where the kind isn't implied by the field, it is `{kind, id}`.
- Official **statuses** keep their engine names (`Burned`, `Confused`…). They are not homebrew references, and every
  comparison already goes through `statusId` (any spelling -> PS id). A homebrew status is referenced by its `hb-` id.
- Labels: `displayName(id)` (utils/slug.ts, the one label rule) returns a homebrew entry's `name` from the campaign's
  docs (recorded whenever the app reads them: `getCustomList`, the sync, `useDynamicList`), `Missing: <id>` for an
  `hb-` id the campaign doesn't have, and the title-cased slug for official ids.
- The registries (`campaignRegistry`) are keyed by id. The sync writes each doc under its doc id, not its name.

## Reference inventory

Fresh grep of `src` (Oct 23, 2026) on top of HOMEBREW_MAP §4. "W" = writer, "R" = reader. Shapes: today -> target.
**43 reference sites.** Every row is either converted by a phase below (column P) or listed as deferred.

### Homebrew docs (`campaigns/{c}/custom_*`)

| # | Field | W | R | Today | Target | P |
|---|---|---|---|---|---|---|
| 1 | every custom doc's id | `saveCustom` db.ts | sync, editors, fetchers | slug of `name`, re-derived on every save (rename = fork) | `hb-<auto>` or official id, kept on save | 1 |
| 2 | sync registry key | homebrewSync.ts `syncRegistry` | every engine registry read | `registryKey(name)` | `registryKey(doc.id)` | 1 |
| 3 | `custom_pokemon.abilities[]` | Step4Learnset.tsx | fetchPokemonData -> `available_abilities[].name` / `ability_id` | display names | ability ids | 3 (migration), 4 (picker) |
| 4 | `custom_pokemon.learnset.{levelUp,machine,egg,tutor}[].name` | Step4Learnset.tsx | `pokemon.ts` learnset, AddPokemonModal random moves | names | move ids | 3 |
| 5 | `custom_pokemon.types[]` | Step1Identity.tsx | instance `types`, TypeDictionary | display names | type ids | 3 |
| 6 | `custom_pokemon.evolutions[].target_species` | Pokémon editor | evolution.ts | name | species id | 3 |
| 7 | `custom_pokemon.pre_evolution` | Pokémon editor | evolution.ts (recursive, no cycle guard) | name | species id | 3 |
| 8 | `custom_pokemon.transformations[].into / item / move` | Pokémon editor | transformations.ts, DMBattlePage prefetch | names / ids | species / item / move ids | 3 |
| 9 | `custom_moves.type` | MoveEditor.tsx | getTypeMultiplier | display name | type id | 3 |
| 10 | `custom_types.*` matchup lists, `status_immunities` | TypeEditor.tsx | TypeDictionary, immunity.ts | lowercased names | type / status ids | 3 |
| 11 | rule param `apply_status.status_name`, `status_choices` | DynamicRuleBuilder | actions/status.ts | free text name | `ref` status | 2 |
| 12 | `cure_status.status_name` (also `major`/`all`) | builder | actions/status.ts | free text | `ref` status (+ the two keywords) | 2 |
| 13 | `check_status.status_value`, `check_status_value.status_value` | builder | conditions.ts | dynamic list / free text name | `ref` status | 2 |
| 14 | `inflicted_status_turns`, `status_countdown_multiplier`, `extend_status_duration`, `set_status_value`, `status_immunity`-style `status` params | builder | engine passives | names | `ref` status | 2 |
| 15 | `set_weather.weather_name`, `check_weather.weather_value`, `side_stat_multiplier.weather` | builder | fields / conditions | dynamic list name | `ref` weather | 2 |
| 16 | `set_terrain.terrain_name`, `check_terrain.value` | builder | fields / conditions | dynamic list name | `ref` terrain | 2 |
| 17 | `set_room.room_name`, `check_room.value` | builder | fields / conditions | free text | `ref` room | 2 |
| 18 | `set_side_condition` / `check_side_condition.condition`, `on_side_condition_start.condition` | builder | turnActions.ts, conditions | free text | `ref` side_condition | 2 |
| 19 | `add_hazard` / `check_hazard.hazard_type` | builder | TurnShared.ts, conditions | dynamic list name | `ref` hazard | 2 |
| 20 | `check_held_item.item_name`, item params (`item`) | builder | conditions / items actions | dynamic list name | `ref` item | 2 |
| 21 | `check_ability.value`, `change_form.ability_id`, `except_abilities` | builder | conditions / formChange | free text | `ref` ability | 2 |
| 22 | `check_type.type_value`, `check_move_type.value`, `type_guard.type`, `damage.type_effectiveness` | builder | conditions / actions | dynamic list display name | `ref` type | 2 |
| 23 | `check_species.species_id`, `change_form.species_id` | builder | conditions / formChange | free text slug | `ref` species | 2 |
| 24 | `check_move_name.value`, `check_turn_move.move`, `custom_move_names` | builder | conditions | free text names | `ref` move (lists stay comma ids) | 2 |

### Pokémon instances (`pokemon_instances`)

| # | Field | W | R | Today | Target | P |
|---|---|---|---|---|---|---|
| 25 | `species_id` | fetchPokemonData, evolution, AddPokemonModal | `speciesIdOf`, check_species, sprites | dex number (`'746'`) for official, name slug for homebrew | species id (slug / `hb-`) | 5 |
| 26 | `ability_id` | AddPokemonModal, EditPokemonModal, evolution | getAbilityTriggers, buildCombatants (`custom_ability` by id **or name**) | name or slug | ability id | 1 (readers by id), 3 |
| 27 | `available_abilities[].name` | fetchPokemonData | Add/Edit modals, evolution slot | names | ability ids (field kept, value is the id) | 3 |
| 28 | `held_item_id` | AddPokemonModal, useInventory, pokemonUtils | getItemTriggers, PokemonTile | slug of name | item id | 1, 3 |
| 29 | `moveset[]`, `learned_moves[]` | Add/Edit modals, PokemonMovesTab, evolution | customMoveData (by id **or name**), moves_details keys | names / slugs | move ids | 1, 3 |
| 30 | `types[]` | fetchPokemonData | TypeDictionary | names | type ids | 3 |
| 31 | `status_conditions[].type` | engine apply_status, EditPokemon | statusRules | engine name / homebrew name | official engine name / homebrew id | 3 |
| 32 | `transformations[]` (copied from species) | fetchPokemonData | transformations.ts | names | ids | 3 |
| 33 | `pokeball` | catch flow | sheet, catch DC | ball slug | item id | 3 |
| 34 | `battle_state.*` (statuses, `ability_id`, `held_item_id` during battle) | turnUpdates | buildCombatants | as instance | as instance | 3 |

### Trainers, sessions, campaign

| # | Field | W | R | Today | Target | P |
|---|---|---|---|---|---|---|
| 35 | `trainers.inventory` keys and `.id` | useInventory, bag spend | BagPanel, bagItems.ts | slug of name | item id | 3 |
| 36 | `trainers.active_perks[]` | (nothing in the UI) | perkRules, turnState | names | skill ids | 3 |
| 37 | `sessions.field_effects.weather / terrain / room` | BattleSetup, set_* actions | fieldRules | names | field ids | 3 |
| 38 | `sessions.field_effects.<side>Hazards / <side>SideConditions` keys | BattleSetup, actions | TurnShared, residuals | names | ids | 3 |
| 39 | `sessions.customOpponents[]` | BattleSetup | buildCombatants | instance shape | as rows 25-34 | 3 |
| 40 | `sessions.queued_actions[].moveName` / `item` | player + DM pages | resolveTurn | move name / item slug | move / item id | 3 |
| 41 | `campaigns.blacklist`, `moveRestraints`, `itemEconomics`, `spawnRarities`, `biomeOverrides` keys | Compendium | Compendium, pickers | names / slugs | ids (policy keyed `{kind,id}` stays a follow-up) | 3 |
| 42 | `custom_skills` -> trainer (`active_perks`) | Trainer Skill editor | as 36 | name | id | 3 |
| 43 | editor "used by" before delete | none | none | nothing checks | `findReferences(kind, id)` over the campaign's docs + instances + trainers | 4 |

## The migration (`src/firebase/migrations/idsMigration.ts`)

One-time, client-side, versioned. `campaigns/{c}.data_version`: missing = 1 (names), 2 = ids, 3 = species ids
(dex numbers -> slugs, see phase 5), **4 = policy maps keyed by id**, **5 = official spellings stored as slugs**
(plus comma lists as id arrays and policy maps keyed by kind, see 'Leftovers' below). `migrateCampaignData` runs each pending step in order; each step bumps the
version only after its writes landed.

1. **Trigger.** `useCampaignData(campaignId)` reads the campaign doc. If `data_version < 2`:
   - the DM sees "Updating campaign data…" while it runs, then a summary dialog (docs rewritten, references remapped,
     the ones it couldn't resolve);
   - a player sees "Your DM needs to open the campaign once to update it" instead of the page.
2. **Read** every `custom_*` doc, the campaign's trainers, its Pokémon instances and its session.
3. **Ids.** Each legacy custom doc gets its new id:
   - a doc whose name (or doc id) is an official entry of that kind is an **override** and keeps the official id;
   - otherwise `hb-<auto id>`.
   The map (`legacy doc id -> new id` per kind) is written to `campaigns/{c}.migration_ids` **before** anything else.
   A re-run after a crash reads that map instead of generating new ids, so no entry is created twice.
4. **Alias map** per kind: `registryKey(name)` and `registryKey(legacy doc id)` -> new id for the campaign's homebrew,
   then any official name -> its slug (`registryKey`). A forked rename keeps both docs (both had references).
5. **Rewrite** with `remap(kind, value)`: a value that is already a new id passes through unchanged (idempotent);
   an alias resolves; anything else is reported as unresolved and left as it is (inert at runtime, shown as missing).
   Applied to rows 3-42 above: the custom docs (new doc at the new id), rule params by the RuleDictionary `ref` kinds,
   instances, trainers, the session.
6. **Write** in `writeBatch`es of ≤ 400 ops: new custom docs, updated instances / trainers / session.
7. **Delete** the legacy custom docs whose id changed.
8. **Finish**: `data_version: 2`, delete `migration_ids`. Only this step marks the campaign done.

The legacy name resolution lives only in this module. After it, nothing reads names: the fetchers, buildCombatants
and the sync match ids only.

**Firestore rules:** the DM may write every doc the migration touches (campaign doc, `custom_*`, the campaign's
trainers, its Pokémon including player-owned ones, the session whose id is the campaign id). A Pokémon whose
`owner_id` points at a deleted trainer fails `ownerInCampaign`, so the migration skips those and lists them.
Rules tests pin the DM writes it needs and that a player can't set `data_version`.

## Phases (one commit each, each with tests that fail on the old code)

1. **Stable ids, no forks.** `saveCustom` keeps `data.id`, a new entry gets `hb-<auto>`; an override saves only its
   changed fields; Duplicate makes a new `hb-` entry. The sync, the harness and the fetchers (`customMoveData`,
   `fetchAbilityData`, `fetchItemData`, `fetchPokemonData`, buildCombatants' custom ability) key and match by id.
   `displayName` labels `hb-` ids.
2. **`ref` rule params.** RuleDictionary `type: 'ref', ref_kind`. The builder shows a picker (search by name,
   stores the id) fed by `useDynamicList` options `{id, label}`. The engine already compares through registries
   keyed by `registryKey`, so ids work; `statusId` keeps official spellings.
3. **Migration** + `data_version` + DM/player states + the legacy fixture test (migrate, battle, compare with the
   un-migrated battle; run twice; crash halfway).
4. **Delete warns, dangling is visible.** `findReferences` + confirm with the list; `Missing: <id>` labels; engine
   tests that an unknown id is inert, never a crash.
5. **Dex numbers -> species ids** (row 25) for new instances and in the migration.
6. **Forms (`base_species_id`)**: decide after 5; write down why if it doesn't fit.

## Progress

Done (commits on main, unsigned):
- [x] **1 Stable ids, no forks** (`5f86247`). `saveCustom` keeps `data.id`, new entries get `hb-<auto id>`; loading an
  official entry and saving it under its own name is a partial override (official id, changed fields only); renaming
  it first or Duplicate makes a new entry. Sync, fetchers, buildCombatants match ids. `displayName` labels `hb-` ids.
  Autocomplete pickers (held item, moves, items) list ids and show labels.
- [x] **2 `ref` rule params** (`5f5be24`). 37 entity-naming params are `type: 'ref', ref_kind` (rows 11-24, plus
  `bypass_hazard`, `counts_as`, `scatter_hazard_move`, `extra_weakness`, `modify_priority.immune_type`). The builder
  offers ability, side condition, room, move, species and skill pickers that were free text. `RefParams.test.ts`.
- [x] **3 Migration** (`bdce35b`, fix `9daee25`). `src/firebase/migrations/idsMigration.ts` (+ Firestore IO);
  `CampaignDataGate` in ProtectedRoute. Rules: **no change needed**; a rules test pins the DM batch (custom doc
  move, player-owned Pokémon, trainer, session, version) and that a player can't set `data_version`.
- [x] **4 Delete warns, Missing labels** (`01ace4a`). `utils/references.ts` (deep scan for the unique `hb-` id);
  Item/Ability/... editors and the Pokédex list confirm with the "used by" list. New campaigns start at version 2.
- [x] Live check (Oct 23): a throwaway legacy campaign migrated (6 docs, 4 records, 0 unresolved), labels on the
  sheet, rename kept the id, delete listed Pikachu + the trainer's bag, a turn on the live chain matched the hand
  numbers; it found and fixed: log lines showing `hb-` ids, the Pokémon panel not loading homebrew moves, `Rain`
  rewritten to `rain` (picker mismatch). QA Kanto Run migrated: 0 homebrew docs, 0 records rewritten, 0 unresolved.
- [x] Pokédex learnset/ability pickers store ids (`a6c5bad`).
- [x] **5 Dex numbers -> species ids** (row 25; `25c6ca8`). `engine/officialSpecies.ts` over
  `data/pokeapiSpecies.json` (PokéAPI GraphQL, `scripts/build-pokeapi-species.mjs`: every pokemon slug, its number, its
  species' dex number, its types). `fetchPokemonData` and evolution write `species_id` = the PokéAPI slug
  (`raichu-alola`) and `dex_number` = the National Dex number (a label: compendium #, cry). Readers: check_species /
  check_form / check_same_species read `species_id` only (no name fallback); species/evolution fetches go through
  `pokeApiSpeciesKey` (a form uses its base's dex number); `speciesWeight` no longer takes numbers (numeric weights
  dropped from psPokedex.json). A suffix form change now builds `castform-sunny` (it built `351-sunny`).
  Migration **version 3**: instances, `form_base`, `battle_state`, session `customOpponents`, custom species
  evolutions / pre_evolution / transformations and `ref species` rule params. A number becomes its species id; a base
  number becomes the form the stored name shows, else the one form whose types match the stored types. Unknown
  numbers are listed as unresolved and left. Tests: `idsMigration.test.ts` (v1 -> v3 chain, v2 -> v3, idempotent,
  crash at each of the 6 commits).
- [x] Live check (phase 5): a throwaway v2 campaign with dex-number Pokémon (Raichu-Alola stored as `26` + its
  name, Charizard `6` with Charizardite X, Pikachu `25`) migrated (3 records), sheet sprites unchanged (10100/6/25),
  compendium #026 and Raichu's evolution line, battle: switch, then Mega Charizard X with STAB Dragon Claw; deleted.
  QA Kanto Run migrated: 6 Pokémon, 0 unresolved; the player's Charmeleon and Beedrill keep their sprites, bags
  unchanged. Found: the encounter setup crashes on a trainer without `role` (fixture-only; the UI always writes it).

- [x] **6 Forms (`base_species_id`)** (`9fe8bd5`; TARGET Decisions 7-8). Official forms are PokéAPI rows
  (`officialBaseOf` / `officialFormsOf`); a homebrew form is a Pokédex entry with `base_species_id`, set by the Pokémon
  editor's "Form of" picker (official or homebrew; self links and A -> B -> A loops refused by `speciesLinkProblem`;
  cloning an official form fills it). Instances carry `base_species_id` (fetchPokemonData, evolution);
  `check_species include_forms` counts a form through `baseSpeciesIdOf`, the in-battle `form_base` or the id prefix.
  The compendium lists a homebrew form right after its base with "Form of X", and the detail drawer lists a species'
  forms (official + homebrew) and a form's base. Bans cover only the row they are set on (lead's call, labelled in
  the editor). The species pickers (`fetchPokemonList`) list ids, so a homebrew species is pickable for a trainer
  again (AddPokemonModal matched names). Migration v2/v3 also map `base_species_id`. Tests: `HomebrewForms.test.ts`.
- [x] **Policy keys by id** (row 41; `9b71cf1`). The compendium keys `blacklist`, `moveRestraints`, `itemEconomics`,
  `spawnRarities`, `biomeOverrides` by the entry's id (homebrew `hb-…`, official slug; `mergeById`, compare tab,
  moderation list labels via `displayName`). Migration **version 4** rekeys a homebrew entry's slugged-name key to its
  id (a key already on the id wins). Keys stay flat ids, not `{kind, id}`: an official move and item with the same slug
  (`metronome`) still share a ban key, as before.
- [x] Final live check (Oct 23): a throwaway v3 campaign with a homebrew "Kantonian Raichu" (base `raichu`) banned
  under its slugged name migrated to v4 (ban now on the `hb-` id); the compendium lists it right after Raichu with
  "Form of Raichu" and Raichu's drawer lists Raichu-Alola and the homebrew form; the Add Pokémon picker finds it by
  name, shows the ban, and after lifting it the stored instance is `species_id: hb-…, base_species_id: raichu`;
  deleted. QA Kanto Run migrated to v4 (no policy maps, 0 records); the player's Charmeleon/Beedrill sprites (5/15)
  and bag (Great Ball, Poké Ball, Potion) unchanged. Noted: a DM opening two campaign routes quickly can see the
  summary dialog twice (the second run is a no-op), and a step with nothing to do still shows "Updated 0 records".

- [x] **Pokédex evolution/transformation pickers store ids, pre_evolution cycle guard** (3d + 3e; `473b3aa`).
  Step5's pre-evolution, evolution target and transformation species/item/move pickers store only a picked id
  (typing filters, it no longer saves free text); cloning an official species stores `pre_evolution` and evolution
  targets as species ids (`lycanroc-midday`, not 'Lycanroc'). The evolution tree reads homebrew species by id (name
  still matches older docs) and stops on a saved loop. The pre-evolution picker refuses self and A -> B -> A
  (`speciesLinkProblem`, shared with "Form of"). Test: `Step5Evolution.test.tsx`. AddPokemonModal's ability choice
  is ids since phase 4.

- [x] **3b Official spellings -> slugs** (migration **version 5**). Official moves, abilities, items and types stored
  in an old spelling ('Thunderbolt', 'Static', 'Leftovers', 'Poké Ball', 'Fire', PS's 'thundershock') become their
  PokéAPI slug in every place version 2 rewrote (one shared walk, `rewriteReferences`: movesets, learned moves,
  ability_id / available_abilities, held items, Poké Balls, used_items, battle_state incl. `moves_details` keys, bag
  keys, rule `ref` params, Pokédex learnsets / abilities / types, move types, session opponents and queued actions).
  Statuses, weather, terrain, rooms, hazards and side conditions keep their engine names (they are engine ids, like
  statuses). A move / ability / type spelling that names nothing is left and listed; items follow PokéAPI's slug rule
  (no full item list in the app). Readers compare ids exactly: `customMoveData`, `fetchItemData`, `fetchAbilityData`,
  `fetchPokemonData`, buildCombatants' custom ability. **The one spelling fold left is `registryKey` inside
  `campaignRegistry` (engine/data/registry.ts)**, for the engine's own runtime names that are not stored references
  (registries keyed 'sunny day' / 'laser focus', field and status engine names, move names passed around as 'Snore').
  Writers: `AutocompleteInput idsOnly` (typing filters; Enter takes the matching id; unknown text stores nothing) on
  Add/Edit Pokémon held item and moves and the rule builder's move / ability / item / type / species params; the bag
  stores the listed id; type_guard's default is 'grass'.

- [x] **3c Comma lists -> multi-ref pickers** (version 5). `status_choices` (status), `except_abilities` (ability),
  `custom_move_names` (move), `custom_move_types` (type, same action) and `check_turn_move.move` (move) are
  `type: 'ref', multiple: true`; the rule builder shows `MultiRefPicker` (search by name, stored ids as removable
  chips; statuses also take a typed engine name). Version 5 splits the old comma strings into id lists (each id
  through the same slug rewrite); the engine reads lists only (`idList`, ruleBasics), and official data
  (Tri Attack, Dire Claw, Heal Bell, Fusion Bolt/Flare, Round) stores lists.

- [x] **Policy keyed by kind** (version 5). The blacklist is one map per kind (`blacklist.<pokemon|items|moves|abilities>.<id>`,
  `utils/policy.ts banOf / bansIn`), so the item Metronome and the move Metronome have separate bans (the other policy
  maps already name one kind each). The compendium toggles write the kind of the tab they sit on; the moderation list
  lifts a ban by its kind. Version 5 splits the flat map: a homebrew id goes to its doc's kind, an official id to every
  kind that has it (noted in the summary as "one ban became a ban on the move and the item"), an id no list knows to
  items; a ban on a deleted homebrew entry is dropped and listed. Map and version in one write.

- [x] **Damage log = HP lost** (PS sim/pokemon.ts `damage()` clamps `d += this.hp`; sim/battle.ts spreadDamage logs
  and returns it). "took N damage", `on_damage_taken` / `on_hit_taken` / `on_attack_hit` `[damage_taken]` now carry the HP
  the target lost. Drain, recoil, Shell Bell (move.totalDamage), Counter / Metal Burst (recordFoeHit) and Innards Out
  (on_fainting previousHp) already used it; `DamageClamp.test.ts` pins all of them with hand numbers. The turn preview's
  per-hit number is now the same HP lost (the formula damage capped at the target's HP; Substitute / Sturdy / Sash as
  the log says), with a KO tag ('KO', or 'KO at high rolls' when only the top of the 85-100 range knocks out);
  `PreviewTarget.rawDamage` keeps the formula number. Pinned in TurnPreviewDisplay.test.ts and the modal test.

- [x] **Migration dialog**: 'Nothing to update' instead of 'Updated 0 records'; a module-level in-flight guard per
  campaign (CampaignDataGate) so two pages opened quickly run once and show the summary once. **Trainer without
  `role`**: Step1Settings reads `role ?? ''`. **Species snapshot** rebuilt from live PokéAPI (REST-authoritative,
  see DATA_SOURCES "Snapshots"): 1351 rows incl. the Legends Z-A Megas; version 5 also rewrites renamed default
  varieties (`pyroar` -> `pyroar-male`).

- [x] Live check (v5, Oct 23): a throwaway v4 campaign (moveset 'Thunderbolt'/'Quick Attack', 'Static', 'Leftovers',
  'Poké Ball', 'Electric', bag key 'Leftovers', a rule with comma lists, a flat `metronome` ban) migrated: 4 records,
  13 spellings to ids, comma lists to id arrays, the ban split into `items.metronome` + `moves.metronome` with the
  "worth a look" note; one dialog. The Ability editor shows the lists as removable chips (Fusion Flare, Thunderbolt;
  Burned, Paralyzed; Soundproof, Good As Gold). Deleted. QA Kanto Run went to v5 with "Nothing to update" (its
  Pokémon already stored slugs); the player's battle page loads (no update notice; Charmeleon/Beedrill sprites 5/15).
  Not checked in the browser: a live battle log line (covered by DamageClamp.test.ts) and the player's Bag tab
  contents (the tab click did not switch in the automation; the stored bag was not touched: no rewrite was needed).

- [x] **3c, second batch: the last comma lists -> multi-ref pickers** (migration **version 6**). `call_forward.move`,
  `combo_move.partners`, `eject_on_drop.except_moves`, `disable_status_moves.except` (move), `ignore_weather.weathers`,
  `set_side_condition.requires_weather` (weather), `ignore_type_immunity.move_types`, `set_type.types`, `change_form.types`,
  `bypass_status_immunity.bypass_type` (type), `remove_hazards.hazards` (hazard), `remove_side_conditions.conditions`
  (side condition) and `extend_field_duration.name` (its kind follows the Field param: `ref_kind_by`) are
  `type: 'ref', multiple: true`. **'all'**: the three lists that can name every entry (`all_option`) offer an 'All' chip,
  stored as `'all'`; no pick means all too (official Rapid Spin / Defog / Terrain Extender keep working). Also turned
  into refs: `bypass_status_immunity.status`, `check_species` / `check_form` `via_status`. Version 6 runs the shared walk
  once more: a stored string is split, a typed name becomes its homebrew entry's id (by name; an id-shaped value never
  does), else the official id (v5 slug rule; fields keep engine names); unknown names are kept and listed. The engine
  reads lists only (`idList`); official data stores lists (RefParams.test scans every registry). Left as text on
  purpose (not entities): `average_stats.stats`, `call_own_move.exclude_flags`, `damage_shield.blocked_categories`,
  formula `choices`.

Not done (next):
- [ ] Single-ref params whose readers still split a comma string for official data that lists several values
  (`check_ability` 'plus,minus', `check_move_type` 'Bug,Ghost,Dark', `check_move_name`, `check_move_target`, status
  immunity `status`): they work, but the picker stores one id. Make them `multiple` when a DM needs several.
