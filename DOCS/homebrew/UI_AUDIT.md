# Homebrew UI audit: every surface that lists or picks a homebrew kind

Oct 23 2026. Why: a custom type never showed up in the Pokémon editor. HOMEBREW_MAP / COVERAGE / GAPS traced
editor → Firestore → registry → engine, and the earlier live checks only opened editors on official entries. This
audit (a) lists every UI surface per kind from the code and (b) created one of each kind in a throwaway campaign
through the real editors and followed each one through the app as the DM and as a player.

Throwaway campaign: `ZZ Homebrew UI Audit` (`MEzmcP5fhSJcHYOIN0yA`). Created through the UI: type **Cosmic**
(weak to Dark, 2× on Psychic/Dragon, ½ on Steel), status **Stardust**, weather **Meteor Shower**, hazard **Star
Shards**, side condition **Nebula Veil**, ability **Starborn**, move **Comet Strike** (Cosmic, 80 BP, On Attack Hit →
Apply Status Stardust on the target), held item **Star Charm**, ball **Comet Ball** (on_catch_attempt ×3), species
**Astrolux** (Starborn, Comet Strike at Lv 1 and as a TM) and its form **Astrolux-Nova**, trainer skill **Stargazer**.
Trainer **Astra** got Astrolux (Star Charm held, Comet Strike taught); a wild battle against Astrolux-Nova used Comet
Strike, inflicted Stardust, set Meteor Shower from the DM controls and caught Nova in the Comet Ball. The player
account joined through `/join/<id>` and opened the compendium.

Screenshots: `DOCS/design/screens/audit-homebrew-ui/`.

Legend for the matrix: **in?** = the campaign's homebrew is offered; **name?** = shown by name, not `hb-…`;
**works?** = picking it stores the id and it works downstream. `L` = verified live, `S` = read from code.

## (a) Consumer matrix

### Type
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Pokémon editor, Typing modal | Pokedex/steps/Step1Identity.tsx:17,237 | **no** (hardcoded 18; text says customs "automatically appear") L | – | stores 'Psychic' display names, not ids S |
| Pokémon editor, evolution `known_move_type` / `party_type` | Pokedex/steps/Step5Evolution.tsx:53,235 | **no** (hardcoded 18) S | – | – |
| Move editor, Type select | homebrew/MoveEditor.tsx:255 | yes L | **no**: `hb-kfmisy…` L | yes (move is Cosmic in battle) L |
| Type editor matchup chips | homebrew/TypeEditor.tsx:63 | yes S | yes S | yes |
| Rule builder `type_selector` fallback | organisms/DynamicRuleBuilder.tsx:232 | fallback hardcodes 18 S | – | – |
| Rule builder `ref` type params | DynamicRuleBuilder via useDynamicList('type') | yes S | yes (displayName) S | yes |
| Type pill everywhere (MoveRow, detail panel, compendium move card, Resolve round, Edit Pokémon) | atoms/TypeBadge.tsx:15 | – | **no**: `Hb-kfmisyiskitl1pqfvuz9` L | – |
| Compendium type filter (Pokémon, Moves) | compendium/CompendiumFilters.tsx:57,95 via constants/compendium.ts:38 | **no** L (registry not synced on this page; when synced it would print `Hb-…`) | **no** S | – |
| Compendium Types tab | compendium/CompendiumTypesTab.tsx:34 | **no** L | **no** S | – |

### Status
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Rule builder Apply Status picker | DynamicRuleBuilder / useDynamicList('status') | yes L | yes L ("Stardust") | yes: applied in battle L |
| Type editor status immunities | TypeEditor.tsx:65 | yes S | ? (lower-cased ids) S | – |
| DM battle Manage → Conditions | battle/CombatantManagePanel.tsx:9 | **no** (hardcoded 7) L | – | – |
| Edit Pokémon status (DM manual) | modals/EditPokemonModal/EditPokemonProfile.tsx:59 | **no** (hardcoded 6) L | – | – |
| Add Pokémon status | modals/AddPokemonModal.tsx (Advanced) | **no** (hardcoded) L | – | – |
| Status pill on a combatant | atoms/StatusTag | yes L ("STD") | abbreviation L | yes |
| Catch modal "Status" row | battle/CatchAssistantModal.tsx | yes L | **no**: `hb-krhajo…` L | DC modifier applied (-2) L |
| Compendium Conditions tab | compendium/CompendiumConditionsTab.tsx:26 | yes L (DM and player) | yes L | – |
| Status length editor majors | molecules/StatusDurationFields.tsx:20 | n/a (lists official majors for "until" options) S | – | – |
| Item editor Fling status | homebrew/ItemEditor.tsx (FLING_STATUSES) | no; engine Fling supports only brn/par/psn/tox (homebrewSync.ts:49) S | – | by design |

### Weather / terrain / room
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Battle setup field selects | BattleSetup/Step1Settings.tsx:62 | yes L | yes L | **no**: nothing chosen on step 1 reaches the battle (also official) L |
| DM battle FieldControls | battle/FieldControls.tsx:39 | yes L | yes L | yes (session weather = id) L |
| Trainer Manager overworld Weather | hooks/useTrainerManager.ts:65 | **no** (filters `e.category`, docs carry `type`) L | – | – |
| Rule builder weather/terrain/room refs | useDynamicList → fieldOptions | yes S | yes S | yes |
| Compendium Environments tab | compendium/CompendiumWeatherTab.tsx:16 (constants ENVIRONMENTS) | **no** (static list) L | – | – |

### Hazard / side condition
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Battle setup hazards | Step1Settings.tsx:65 | yes L | yes L | **no** (setup field never applied, see above) |
| Rule builder add_hazard / side condition refs | useDynamicList | yes S | yes S | yes |
| Compendium Environments tab | CompendiumWeatherTab.tsx | **no** L | – | – |
| Battle setup side conditions | – | no picker for any side condition (official too) | – | – |

### Ability
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Pokémon editor learnset abilities | Step4Learnset.tsx:159 | yes L | yes L | yes L |
| Add Pokémon ability select | AddPokemonModal.tsx | yes L | yes L | yes L |
| Edit Pokémon ability + description | EditPokemonModal/index.tsx:177 | yes L | yes L | **description "No description found."** (fetchAbilityData without campaign) L |
| Trainer detail panel | organisms/PokemonDetailPanel | yes L | yes L | – |
| Compendium Abilities tab | Compendium.tsx | yes L (DM + player) | yes L | – |

### Move
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Pokémon editor learnset / TMs / egg | Step4Learnset.tsx:116,208 | yes L | yes L | yes L |
| Add Pokémon manual moves | AddPokemonModal.tsx:545 | yes L | yes L | yes L |
| Edit Pokémon Moves tab (known move row) | EditPokemonModal/index.tsx:189 | yes L | yes | **stuck on "Loading…"** (fetchMoveData without campaign) L |
| Bag TM teaching | hooks/useInventory.ts:121 | – | – | fetchMoveData without campaign (homebrew TM can't load) S |
| DM battle Fight menu / MoveRow | battle/CombatantActionMenu, molecules/MoveRow | yes L | yes, type pill raw L | yes: damage + Stardust L |
| Resolve round modal | modals/TurnResolutionModal.tsx | yes L | type pill raw; roll prompts say "hb jjouaylepybwzsezvsvk" (engine/turn/TurnMoveExecutor.ts:81) L | yes L |
| Compendium Moves tab | Compendium.tsx | yes L | name yes, type pill raw L | – |
| Evolution `known_move` condition | Step5Evolution.tsx | yes S | yes S | – |

### Item (held, ball, bag, evolution)
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Add Pokémon held item | AddPokemonModal.tsx:511 | yes L | yes L | yes L |
| Edit Pokémon held item (from bag) | EditPokemonProfile.tsx:266 | bag only S | yes | – |
| Trainer bag: "Search database to add item" | hooks/useInventory.ts:41 | **no** (fetchItemList() without campaign) L | – | – |
| Poké Ball select (Add / Edit Pokémon) | molecules/PokeballSelect.tsx:8 (catching.allPokeBalls) | **no** outside battle (ItemMechanics only synced on battle pages) L | **no** (`ballLabel` → "Hb Vuytgf…") S | – |
| Pokémon editor wild ball preview | Step2Biology.tsx:225 | yes (page syncs) S | **no** (ballLabel) S | – |
| Catch modal ball list | battle/CatchAssistantModal.tsx:177 | yes L | **no**: "Hb Vuytgf0nfdqslkop4rsy" L | yes: ×3 applied, caught L |
| Evolution / Mega required item | Step5Evolution.tsx:327 | yes S | yes S | – |
| Compendium Items tab | Compendium.tsx | yes L (DM); player saw Comet Ball but not Star Charm (not traced) | yes L | – |

### Species / forms
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Pokémon editor Form of / clone / evolution targets | Step1Identity.tsx:89,125; Step5Evolution.tsx:135 | yes L | yes L | yes L |
| Add Pokémon species search (Trainer Manager, wild opponents) | AddPokemonModal.tsx:76 | yes L | yes L | yes L |
| Battle (DM) cards, turn order, catch | DMBattlePage | yes L | yes L | yes L |
| Compendium Pokémon tab | Compendium.tsx:133 + utils/pokeApi/pokemon.ts:90 | yes L | yes | **every homebrew species listed twice** (fetchPokemonListWithIds keys homebrew by slugified name, Compendium by id) L |
| Rule builder species refs | useDynamicList('species') | yes S | yes S | yes |

### Trainer skill
| Surface | file | in? | name? | works? |
|---|---|---|---|---|
| Rule builder skill refs | useDynamicList('skill') | yes S | yes S | – |
| Assigning a skill to a trainer | – | **no surface exists** (GAPS B1; TARGET Decision 2 undecided) | – | – |

## (b) Failures, ranked by how badly they block a DM

| # | Failure | Kind | Where | Status |
|---|---|---|---|---|
| 1 | Custom types can't be given to a Pokémon: the Typing modal lists only the 18 official types and claims customs appear automatically; the evolution type conditions are hardcoded too; the editor stores display names ('Psychic') instead of type ids | type | Step1Identity.tsx:17,237,279; Step5Evolution.tsx:53 | FIXED 976f3bb (live: Cosmic listed in the Typing modal) |
| 2 | Battle setup's weather / terrain / room / hazards never reach the battle: BattleSetup writes `fieldSettings`, nothing reads it, DM page reads `field_effects` (official and homebrew) | weather, hazard | pages/BattleSetup.tsx:133 | FIXED 2810b3a |
| 3 | Homebrew items can't be put in a bag: the bag's add-item search lists only PokéAPI items | item | hooks/useInventory.ts:41 | FIXED 475425d |
| 4 | Custom statuses can't be set by the DM: battle Manage conditions, Edit Pokémon status and Add Pokémon status are hardcoded lists | status | CombatantManagePanel.tsx:9; EditPokemonProfile.tsx:59; AddPokemonModal.tsx | FIXED dcc4b46 |
| 5 | Custom type ids shown raw everywhere a type pill is drawn ("Hb-kfmisy…"): Move editor select, MoveRow, detail panel, compendium, Resolve round | type | atoms/TypeBadge.tsx:15; MoveEditor.tsx:255 | FIXED 976f3bb |
| 6 | Homebrew balls missing from the Poké Ball pickers outside battle, and shown as "Hb Vuytgf…" where they appear (catch modal, Step2Biology) | item (ball) | molecules/PokeballSelect.tsx; engine/catching.ts:79 | FIXED 6897053 |
| 7 | Trainer Manager's overworld weather never lists custom weather (`e.category` vs the stored `type`) | weather | hooks/useTrainerManager.ts:67 | FIXED 2e44d5f (it also read the wrong collection: a top-level `environments`; now `useDynamicList('weather', campaignId)`); live: the overworld Weather select lists Meteor Shower |
| 8 | Edit Pokémon: a homebrew move stays "Loading…" and a homebrew ability says "No description found." (fetchers called without the campaign) | move, ability | EditPokemonModal/index.tsx:177,189 | FIXED 4727f07 (also bag TM compatibility, form move prefetch, compendium evolution tree; the guard test fails on a fetcher call without its campaign argument); live: Edit Pokémon on a homebrew Astrolux shows Comet Strike's data, Starborn's description, and the level-up learnset (Comet Strike, Tackle) |
| 9 | Compendium lists every homebrew species twice | species | utils/pokeApi/pokemon.ts:119 | FIXED c3100d7 |
| 10 | Compendium Types tab and type filters omit custom types (and would print `Hb-…`) | type | constants/compendium.ts:38; CompendiumFilters.tsx; CompendiumTypesTab.tsx | FIXED 976f3bb |
| 11 | Catch modal shows a custom status as its raw id | status | CatchAssistantModal.tsx | FIXED dcc4b46 |
| 12 | Compendium Environments tab omits custom weather / terrain / room / hazards / side conditions | weather, hazard, side condition | CompendiumWeatherTab.tsx | FIXED 7d632df (live: player sees Meteor Shower, Star Shards and Nebula Veil under Weather / Entry Hazards / Side Conditions) |
| 13 | Roll prompts name a homebrew move by its raw id ("hb jjouaylepybwzsezvsvk lands a critical hit") | move | engine/turn/TurnMoveExecutor.ts:81 | FIXED a8faae3 (every user-facing id in engine prompts and logs now goes through logName: hit/crit/damage/hit-count/lock-in prompts, grudge, encore, berries, fling, bag items, transformations; the battle UI's queued-action text uses displayName); live: Resolve round asks "Astrolux's Comet Strike hits Astrolux? (90%)" |
| 14 | Bag TM use loads the move without the campaign (homebrew TM) | move | hooks/useInventory.ts:121 | FIXED 475425d |
| 15 | Rule builder `type_selector` falls back to a hardcoded 18-type list | type | DynamicRuleBuilder.tsx:232 | FIXED 976f3bb |
| 16 | Trainer skills can't be assigned to a trainer anywhere | skill | – | open: needs Kendon (TARGET Decision 2) |
| 17 | Player compendium lists all homebrew, not only what the player has encountered | all | Compendium.tsx | FIXED 17dc365: utils/discovery.ts. Discovered = owned/held/known by the player's Pokémon, in their bag, or seen in a battle they took part in (the DM battle page writes `trainers/<id>.discovered.<hb-id>`); DM override per entry in `campaigns/<id>.homebrew_visibility` ('listed' / 'hidden'; none = discovered), set from every homebrew editor (Pokédex included) and the compendium moderation panel. No rules change (DM-only fields under the existing rules); rules test 'homebrew discovery' pins it. Live: before a battle the player saw only what Astra's Pokémon carried; after the DM opened the battle, Meteor Shower and Nebula Veil appeared; Star Charm set to listed appeared, Comet Strike set to hidden disappeared although owned |
| 18 | No battle-setup picker for side conditions (official or homebrew) | side condition | Step1Settings.tsx | FIXED 505e019; live: Nebula Veil + Reflect on the player side and Tailwind on the opponent side reached the battle (field line, Tailwind doubled the opponent's Speed in the turn order) |
| 19 | Player Items tab showed Comet Ball but not Star Charm | item | Compendium.tsx | not reproducible at 7d632df: live, the player's Items tab lists both a custom held item and a custom ball (All, Homebrew, and each one under its own category). Likely cause of the audit observation: with the Pokéball category picked only the ball shows, by design. Found while tracing: picking any category hides every official item (official items carry category `official`), see #20 |
| 20 | Compendium Items category filter hides every official item (official entries are given category `official`, so only homebrew matches a category) | item | pages/Compendium.tsx filteredItems | FIXED 5d0a751: official items carry their PokéAPI category (`fetchItemCategoryMap`), and one shared `utils/itemGroups.ts` maps each filter group to PokéAPI categories for the filter and the Item editor (old `held_item`/`berries`/`key-items` docs read as their group). Live: each of the 8 groups lists official items (Held 256, Poké Ball 27, Berry 73, Key 235) |

## Guard

`src/utils/__tests__/homebrewListGuards.test.tsx` fails when: a hand-written list of official types (three in a row as
string literals) appears outside `hooks/useTypeOptions.ts`; any file says custom entries "will automatically appear
here"; an `<option>` uses its own value as its label (`value={x}>{x}<`, an id shown raw); or TypeBadge prints a
homebrew type's id. Shared sources now: types `useTypeOptions`, hand statuses `useStatusOptions`, everything else
`useDynamicList` / the `fetch*List(…, campaignId)` fetchers.

## Live re-check and cleanup

After the fixes the Pokémon editor's Typing modal listed Cosmic after the 18 official types, with the corrected
footer. The throwaway campaign was then deleted with all its custom docs (13), Pokémon, trainer and session; the
player is still in QA Kanto Run. Not re-checked live (unit tests only): setup field, bag search, status pickers,
ball labels, compendium duplicates.

## Second pass (Oct 23 2026, #7 #8 #12 #13 #17 #18 #19)

Throwaway campaign `ZZ Homebrew UI 2` (`2Ia32Xx9nPLDjQkYRhBy`): weather Meteor Shower, hazard Star Shards, side condition
Nebula Veil, ability Starborn, move Comet Strike (80 BP, 90%), held item Star Charm, ball Comet Ball, species Astrolux
(Starborn; Comet Strike and Tackle at Lv 1), all made through the editors; trainer Astra linked to the player, holding
Astrolux; a wild battle against a second Astrolux with side conditions picked at setup. Screenshots `07-`, `08-`, `12-`,
`13-`, `17-`, `18-`, `19-` in `DOCS/design/screens/audit-homebrew-ui/`. Afterwards the campaign, its 8 custom docs,
Pokémon, trainer and session were deleted; the player is still in QA Kanto Run.

Test-only (not exercised live): the guard for fetcher calls missing their campaign argument, the bag TM and form-move
fetches (#8), every engine log string other than the hit/crit/damage prompts (#13), the Pokédex editor's visibility
select (same component as the other editors, which was checked live), types/statuses in the player compendium (#17).
