# Homebrew gaps, ranked by how much they block a DM (Oct 22, 2026, at `9492480`)

Each gap gives the evidence (file:line), a concrete fix and the test to add. Where a gap is marked **verified**, it was
reproduced with a throwaway vitest outside the repo (config in `$TMPDIR`, nothing in `src` touched). The other gaps are
traced by reading the code. Tiers:
- **A**: homebrew silently does the wrong thing at the table.
- **B**: a DM cannot build something official content can do.
- **C**: data entered in an editor is ignored, or a reference breaks quietly.
- **D**: tests are missing.

## Top 10

| # | Tier | Gap | Where |
|---|---|---|---|
| 1 | A | A homebrew held item whose name has a space does nothing in battle | `useHomebrewSync.ts:56` vs `triggers.ts:51`, `AddPokemonModal.tsx:510`, `useInventory.ts:107` |
| 2 | A | Homebrew move passives apply twice when the name is one word or copies an official move | `useHomebrewSync.ts:87` + `damageModifiers.ts:323` |
| 3 | A | Deleting or changing an override of official weather / terrain / room breaks the official one for the session | `useHomebrewSync.ts:107-115, :131` |
| 4 | A | Status editor's "Volatile" box is ignored: custom volatiles act as major statuses and survive switching | `RuleEvaluator.ts:104`, `conditions.ts:236`, `turnActions.ts:221` |
| 5 | B | Trainer skills cannot be given to a trainer, and the skill kind is ignored (Kendon's known gap) | `useTrainerManager.ts:120`, `battleSetup.ts:144` |
| 6 | B | Custom types can't be picked for a move, and can't be matched against other custom types | `MoveEditor.tsx:236-239`, `TypeEditor.tsx:10, :75` |
| 7 | B | Homebrew moves can't target anything but one Pokémon (no spread, ally, self or field target) | `utils/pokeApi/moves.ts:48` |
| 8 | B | The rule builder offers every event to every entity, but most events are read only for abilities; `on_healing` is never read | `DynamicRuleBuilder.tsx:339-361`, HOMEBREW_MAP hook diagram |
| 9 | C | Editor fields the engine ignores: item stat modifiers, environment duration, species catch rate, ability description, status abbreviation / colour / catch DC (**FIXED** 759f213, 1bc4fbb; skill fields wait for B1) | see C1 |
| 10 | C | No reference checks: delete or rename anything and its references go inert; renames silently fork the doc | `db.ts:199-200`, `useHomebrewWorkspace.ts:105` |

## A: homebrew silently does the wrong thing

### A1. Multi-word homebrew held items have no effect (verified)
- **FIXED 8040837:** every registry is wrapped by `campaignRegistry` (`engine/data/registry.ts`); reads and writes go
  through `registryKey`, so slug, name and underscore id all find the entry. Test: `HomebrewE2E.test.ts` A1.
- **What happens:** `useHomebrewSync` keys the registry by lowercased name: "Thorn Orb" becomes `ItemMechanics['thorn orb']`
  (`useHomebrewSync.ts:56`). Every way of giving a Pokémon an item stores the slug `thorn-orb`:
  - AddPokemonModal (`AddPokemonModal.tsx:510`);
  - the inventory key (`useInventory.ts:107`), via Give (`pokemonUtils.ts:245`).

  `getItemTriggers` looks up only `held_item_id.toLowerCase()` (`triggers.ts:51`).
- **The probe:** `getItemTriggers({held_item_id:'thorn-orb'})` returned 0 rules and `'Thorn Orb'` returned 1.
- **Why the tests miss it:** the bag (`bagItems.ts:21`) tries all three spellings, so bag use works. Every homebrew
  held-item test injects `custom_held_item` (`Wave6HeldItems.test.ts:40`), which production never sets.
- **Fix:** one key function, e.g. `registryKey(name) = slugify(name)` in `utils/slug.ts`, used by `useHomebrewSync`
  (all registries) and every registry lookup. Keep the name-with-spaces key as a read fallback for one release.
- **Test:** `engine/__tests__/HomebrewKeys.test.ts`. Build a fake Firestore snapshot for `custom_items` named
  "Thorn Orb" through the real `useHomebrewSync` (mock `onSnapshot`). Then `buildCombatants` a Pokémon with
  `held_item_id: 'thorn-orb'`, run `resolveTurn`, and assert the item's rule fired. Repeat the test for abilities, statuses,
  skills and field effects with multi-word names.

### A2. Homebrew move passives are counted twice (verified)
- **FIXED c47bf85:** custom_moves are no longer mirrored into MoveMechanics; every reader uses `moveOwnRules(move)`
  (a custom move's own triggers, else the official entry). Test: `HomebrewE2E.test.ts` A2.
- **What happens:** custom moves are synced into `MoveMechanics` (`useHomebrewSync.ts:87`) **and** loaded with their own
  `triggers` (`moves.ts:57`). Several readers add both lists without checking `move.custom`:
  `damageModifiers.ts:323`, `CombatantProperties.ts:418, :520`, `battleSetup.ts:265`.
- **When it bites:** the key `MoveMechanics[moveSlug(move)]` matches whenever the name is one word ("Blast"). It also
  matches a homebrew edit of an official move ("Flamethrower"). The probe gave `getDamageModifiers` → `[2]` before the
  sync and `[2, 2]` after, so a ×2 move hits ×4.
- **Fix:** the clean option is to not sync `custom_moves` into `MoveMechanics`, because `moves_details` already carries
  them. If something needs the registry, make every reader use the `move.custom ? triggers : MoveMechanics` pattern that
  `TurnShared.ts:61` and `accuracy.ts:19` already use.
- **Test:** a homebrewParity case. A homebrew one-word move with passive `multiply_base_power ×2`, and the registry entry
  present, deals the same damage as an official ×2 move.

### A3. Field-effect overrides wipe the official entry
- **FIXED 32f242c:** registries keep official entries untouched; campaign writes go to an overlay read first, and
  environments go through the same `syncRegistry`. Overrides are partial (no `triggers` = official rules; a type doc keeps
  the matchups it doesn't set). Test: `HomebrewE2E.test.ts` A3.
- **What happens:** `custom_environments` has its own listener, which doesn't keep the originals the way `syncRegistry` does
  (`useHomebrewSync.ts:43-77`).
  - Adding a campaign "Rain" overwrites `WeatherMechanics.rain` (`:115`).
  - Modifying or removing it deletes the key (`:107`).
  - Unmount deletes every key it added (`:131`).
- **Result:** a DM who clones official Rain and later deletes the copy, or simply leaves the battle page, removes rain's
  rules for the rest of the browser session.
- **Fix:** route environments through `syncRegistry` with a per-type registry pick (`toValue` + registry chosen by
  `data.type`), so `originals` restore the official entry.
- **Test:** in `useHomebrewSync.test.ts`, add an env doc named `rain` and assert the registry holds the homebrew rules.
  Then remove it, and also unmount, and assert `WeatherMechanics.rain` is the official rules again.

### A4. Custom volatile statuses behave as major statuses
- **FIXED 3a22bbb:** the Volatile box syncs into `CustomStatusKinds`; `isVolatileStatus` / `isMajorStatus` read it. A
  volatile clears on switch-out and lets a burn land; an unticked campaign condition is the one major status. Test:
  `HomebrewE2E.test.ts` A4.
- **What happens:** `newStatusEntry` sets `is_volatile` only from the fixed id list (`RuleEvaluator.ts:104`,
  `ruleHelpers.ts:108`). The Status editor's `is_volatile` (`StatusEditor.tsx:20`) is never read.
- **Result:** a homebrew "Frightened" marked Volatile:
  - counts as the Pokémon's major status (`check_status` Any Status, `conditions.ts:236`), so burn and sleep then fail;
  - is not cleared on switch-out (`turnActions.ts:221`);
  - is not Baton Passed (`turnEnd.ts:41`).
- **Fix:** sync the flag (e.g. `CustomStatusInfo[key] = { is_volatile }` beside `CustomStatusDurations`), and have
  `isVolatileStatus` consult it.
- **Test:** a homebrew volatile clears on switch-out and doesn't block a burn; an unflagged homebrew status still counts
  as major.

### A5. Player-side pages don't see campaign rules
- **FIXED e756224:** TrainerBattlePage and the Pokémon editor's catch simulator (Step2Biology) mount `useHomebrewSync`. Test:
  `TrainerBattlePage.test.tsx` (a campaign bag item in the player's Bag).
- **What happens:** only `DMBattlePage` mounts `useHomebrewSync` (`DMBattlePage.tsx:63`). On `TrainerBattlePage` the Bag
  tab offers only items `isBagItem` finds in `ItemMechanics` (`TrainerActionTabs.tsx:157`), so **campaign bag items never
  appear for players**. The Pokémon editor's catch simulator (`Step2Biology.tsx:31`) also lists no campaign balls.
- **Fix:** mount `useHomebrewSync(campaignId)` in TrainerBattlePage, and in HomebrewEngine for the simulator. Both are
  read-only.
- **Test:** `pages/__tests__/TrainerBattlePage.test.tsx`: a campaign item with `on_bag_use` is listed in the Bag tab.

## B: a DM cannot build what official content can

### B1. Trainer skills have no battle hookup a DM can use (Kendon: known gap; target in TARGET.md B2)
**Today**, about half of the plumbing exists:
- `custom_skills` syncs into `TrainerSkillMechanics` (`useHomebrewSync.ts:89`).
- `buildCombatants` copies `trainer.active_perks` onto each combatant (`battleSetup.ts:144`).
- The engine reads perk rules at turn start (`turnState.ts:99-106`), at end of turn (`residuals.ts:124`), in every
  broadcast (`RuleEvaluator.ts:398`) and as passive properties (`CombatantProperties.ts:41, :321`; `damageModifiers.ts:195`;
  `immunity.ts:66`).

**What's missing:**
1. Nothing writes `active_perks` (only `useTrainerManager.ts:120` sets `[]`), so no skill can be equipped.
2. The skill kind (aura / action / passive, `TrainerSkillEditor.tsx:24-28`) is ignored: every skill runs as an aura on each
   of the trainer's active Pokémon, even "Narrative passive".
3. `requirements` is free text.
4. There is no trainer-level context: no `[trainer.*]` tokens, and no "once per battle" or "trainer action" use.
5. Keys don't match: production keys skills `'rallying cry'`, but the only engine test uses `'rallying-cry'`
   (`CampaignHomebrewIntegration.test.ts:194`).

**Sketch of what it needs:**
- **Assignment.** Add a Skills section to the trainer sheet (TrainerManager) that writes `trainer.active_perks: string[]`
  of skill ids. Add a `firestore.rules` case: the DM writes it and a player can't, plus a rules test. Store **ids**
  (registry-key slugs, A1), not names.
- **Scope.** A skill rule's event `parameters.scope`:
  - `holder` (today's behaviour: each active Pokémon of the trainer);
  - `side` (once per side, e.g. a field aura);
  - `trainer` (actions).

  `perkRules` keeps feeding the holder scope. A side-scoped skill runs once per side in the turn-start and residual loops,
  with `attacker` = each active ally in turn, so it isn't multiplied by party size.
- **Use kinds.**
  - `passive` (always on).
  - `once_per_battle`: tracked in `session.skills_used[trainerId]`, the same pattern as `transformations_used`
    (`transformations.ts:127-133`).
  - `trainer_action`: a new queued action `{type: 'SKILL', skillId, targetId}` in the switch / item bracket, like
    `on_bag_use`.
- **Events and actions.** Reuse what exists: on_turn_start, on_turn_end, on_enter_field, on_attack_hit, on_damage_taken,
  on_fainting, on_ally_faint, passive (modify_stat, multiply_damage, modify_priority...). Add one event, `on_skill_use`,
  for trainer actions, and the formula tokens `[trainer.level]`, `[trainer.badges]`, `[trainer.party_size]`
  (`rules/formula.ts`). Add a condition `check_trainer_skill` so other rules can test "this trainer has X".
- **Tests:**
  - `engine/__tests__/TrainerSkills.test.ts`, production-shaped: a Firestore skill doc → sync → a trainer with
    `active_perks: ['rallying-cry']` → `buildCombatants` → `resolveTurn`. Assert the stage change and that only that
    trainer's side gets it.
  - The same test for side scope (applies once, not per Pokémon), for once-per-battle (the second use is refused), for the
    trainer action (it takes the turn and spends the use), and for the `passive` kind (it does nothing in battle).
  - A rules test for the `active_perks` write.

### B2. Custom types are second-class
- **FIXED b771382:** Move editor lists campaign types (no "Cosmic (Example)"); Type editor matchups list official +
  campaign types and immunities list every status; `getTypeMultiplier` compares through `registryKey`. Tests:
  `CustomTypes.test.tsx`, `HomebrewE2E.test.ts` B2.
- **What happens:**
  - Move editor lists the 18 official types plus a hardcoded placeholder "Cosmic (Example)" (`MoveEditor.tsx:19-22,
    :236-239`). A DM cannot give a move a custom type, except by editing data.
  - Type editor matchups list only the official 18 (`TypeEditor.tsx:10, :75`), so custom↔custom matchups are impossible.
  - Its status immunities are 5 hardcoded majors (`TypeEditor.tsx:15`): no "immune to confusion" or to a custom status.
- **Fix:** feed all three from `useDynamicList('type' | 'status', campaignId)`, which already merges custom names
  (`useDynamicList.ts:62-63`).
- **Test:** a MoveEditor test that a campaign type appears and saves; a TypeEditor test that toggling a custom type writes
  it; an engine test for a custom type vs a custom type (×2).

### B3. Homebrew moves can't change their target
- **FIXED b9a1be7:** Move editor has a Target select (PokéAPI target ids, saved as `target`); the tabletop panel is
  labelled tabletop only. Tests: `MoveEditor.test.tsx` target, `HomebrewE2E.test.ts` B3 (spread x0.75).
- **What happens:** `fetchMoveData` gives homebrew moves `customMove.target || 'selected-pokemon'` (`moves.ts:48`), but the Move
  editor had no target field. The range / AoE fields are tabletop only; the engine reads only `range_type: 'self'`
  (`priorityCrit.ts:66`).
- **Result:** no homebrew Earthquake (spread, 0.75), Helping Hand (ally) or Swords Dance-like self move. A self move can
  still be faked with `target: self` actions.
- **Fix:** a Target select in Move editor with PokéAPI's target ids (`getTargetOptions` reads them).
- **Test:** a homebrew `all-other-pokemon` move hits both foes and the ally, each at 0.75 (`calcMove.spreadHit`), in
  doubles, like Earthquake.

### B4. The builder offers events the entity can't use
- **FIXED 0a58fbc:** events carry `owners`; `DynamicRuleBuilder owner=` offers only those; `on_foe_ko`, `on_using_move`,
  `on_weather_change` read `holderRules` (ability + item + perks); `on_healing` removed (no reader). Test:
  `HomebrewE2E.test.ts` B4.
- **What happens:** `DynamicRuleBuilder` lists all 29 events for every editor (`:339-361`). The engine reads many of them
  only from abilities:
  - on_using_move (`movePreparation.ts:352`), on_flinch (`TurnImmobilization.ts:126`), on_weather_change
    (`turnState.ts:158`), on_foe_ko (`TurnShared.ts:769`), on_eat_berry (`:261`), on_side_condition_start
    (`turnActions.ts:344`);
  - room rules are passive only;
  - hazards run only on_enter_field;
  - on_healing has no reader at all.
- **Result:** a DM's homebrew "Choice Scarf that boosts on flinch" saves and does nothing.
- **Fix:** add `owners: ('ability'|'item'|'status'|'move'|'field'|'hazard'|'side'|'skill')[]` to each `ENGINE_EVENTS`
  entry, filter the builder by it, and widen the cheap ones to `ownedRules` (items and skills on on_using_move,
  on_weather_change, on_foe_ko). Remove `on_healing`, or wire it into `applyRuleResult`'s heal path (PS onTryHeal / onHeal).
- **Test:** extend `ActionReaders.test.ts` with an "every event has a reader for each owner it lists" check. Add one
  homebrew-item test per widened event.

### B5. Official things homebrew can't do (the rest)
- **FIXED** (a3aa31b, 044654d, 3e738b0, c9c3bce): every bullet below is fixed or, for the last, documented only.
- **StatusDurations fields: FIXED a3aa31b.** StatusDurationFields has a "More" fold: needs_status, end_status, end_faint,
  tick_text, removes_type, needs_airborne, max_layers + layer_boosts, if_acted / if_pending, last_move (+ fail flag).
  `values`, `replace_with` and `cancels` stay data-only. Tests: `StatusDurationFields.test.tsx`; `HomebrewE2E.test.ts` B5
  (a homebrew "Drowsy", end_status Asleep, matches Yawn turn for turn; needs_status fails on a statused or Insomnia
  target, as PS yawn.onTryHit).
- **StatusDurations fields** with no Status editor field: needs_status, end_status / end_faint / tick_text (Yawn, Perish
  Song), removes_type (Roost), needs_airborne, max_layers / layer_boosts (Stockpile), values, if_acted / if_pending,
  last_move. Add them to `StatusDurationFields` (a "More" fold). Test: a homebrew "Drowsy" with end_status Sleep works like
  Yawn.
- **Item fields: FIXED 044654d.** The Item editor has a Battle data section: Fling power + effect (brn / par / psn / tox /
  flinch), Berry, Can't be removed, Evolution item. The first four sync into `CustomItemData` in PS's item shape, and
  `getPsItem` lays them over PS's entry (by registry key or PS id), so Fling, isBerryItem and itemLockedTo read homebrew
  with no new reader; an official copy starts from PS's values. `evolution_item` travels with the inventory record
  (fetchItemData) and makes `applyPokemonItemEffect` record the use for the 'item' evolution condition. The dead
  `held_item.fling_power` read in formula.ts is gone. Tests: `HomebrewE2E.test.ts` B5 items (flung for 90 = 41, as
  Grip Claw), `ItemEditor.test.tsx` battle data.
- **Item fields** with no Item editor field: Fling power / effect, berry flag, cannot-be-removed (`takeLocked`), evolution
  item. Test: a homebrew item flung for 90.
- **Form changes: FIXED 3e738b0.** `engine/formTargets.ts formChangeTargets` walks the ability, held item, moves
  (`moveOwnRules`) and status rules (`statusesInPlay`: the statuses combatants have, plus every status an apply_status in
  any combatant's ability / item / move rules names), plus the special transformations; DMBattlePage's prefetch uses it.
  TrainerBattlePage has no prefetch and needs none: only the DM page resolves turns (it prefetches for every combatant,
  player Pokémon included). Test: `HomebrewE2E.test.ts` B5 form-change prefetch (item, move, foe-inflicted status; the
  item's change_form then switches the form).
- **Form changes from items, statuses or moves:** `change_form` targets are prefetched only from **ability** triggers
  (`DMBattlePage.tsx:186-189`). A homebrew Griseous-Orb-style item or a move-driven form gets no `form_stats`. Fix: walk
  `getItemTriggers`, the moves' triggers and status rules too. Test: a prefetch test with an item `change_form`.
- **Species `forms[]`: FIXED c9c3bce (removed).** The dead field is gone from the Pokédex editor's defaults, and a save
  drops it from older docs (test: `PokemonEditor.test.tsx`). Forms stay separate species for now. The
  `base_species_id` model (TARGET.md §1) is deliberately left for the later names-to-ids job, not built here.
- **Species `forms[]`**: no editor, no reader (`PokemonEditor.tsx:171`). Regional or battle forms must be separate
  species. Either drop the field, or adopt the `base_species_id` model in TARGET.md §1.
- **Things homebrew can do that official can't** (documented only, by design; no work planned): tabletop grid fields (moves, species); `custom_logs` on abilities;
  arbitrary species tags; transformations of any kind on any species. Official transformations come only from
  psPokedex.json, and a DM can't add one to an official species without cloning it.

## C: editor data ignored, references that break quietly

### C1. Editor fields the engine ignores
- **PARTLY FIXED 759f213:** Item editor stat modifier -> passive `multiply_stat` at sync; species `catch_rate` copied onto
  new Pokémon; ability `description` -> `effect_text`; Field editor's Duration field removed (the setter's Turns
  decides, as PS). Skill fields: B1. Move tabletop fields: labelled tabletop only (B3).
- **FIXED 1bc4fbb:** Status editor's abbreviation, colour, cure text and catch DC modifier sync into
  `CustomStatusDisplay` (`homebrewSync.ts` toStatusDisplay; colour must be a hex colour). StatusTag takes `abbreviation` /
  `color` props, which every caller fills from `utils/statusTag.ts statusTagProps` (the atom has no registry access).
  `catch_dc_modifier` -> `catchFormula.ts statusDcModifier` (CatchAssistantModal sums the Pokémon's conditions; shown as a
  row). Cure text: the only place official cure text shows is the Compendium's Conditions tab, which now lists the
  campaign's conditions too (cure, catch modifier, pill). A saved copy of an official status adds no catch modifier and
  keeps the official colour unless the DM sets them. Pills read the registry, so they show the custom look only on pages
  that mount useHomebrewSync (the battle pages, the catch simulator). Test: `HomebrewStatusDisplay.test.tsx`.
- **Also FIXED ee908f9:** the Field editor was listed twice (two tabs); it is now
  only in its own tab, Field (the tabs are flat since the Pokémon rename).
| Field | Editor | Reader | Fix and test |
|---|---|---|---|
| `modifiers.stat_target / multiplier` ("Static math modifiers… passively applied") | `ItemEditor.tsx:161-187` | none | Remove the panel, or convert it on save to a passive `multiply_stat` rule. Test: a saved ×1.5 Attack item raises Attack. |
| Environment `duration` | `FieldEditor.tsx:98-102` | none (setters use their `duration` param, `actions/field.ts:54`; DM controls set no counter, `DMBattlePage.tsx:320`) | Use the entry's `duration` as the default in `setFieldEffect` and in the DM controls. Test: a homebrew 3-turn weather set by the DM ends after 3. |
| Species `catch_rate` | `Step2Biology.tsx:188` | not copied onto the instance (`pokemon.ts:203-245`); `CatchAssistantModal.tsx:68` falls back | Copy `catch_rate` in `fetchPokemonData`. Test: a homebrew species' rate reaches `ballCatch` / the DC. |
| Ability `description` | `AbilityEditor.tsx:150-157` | `fetchAbilityData` returns `customAbility.effect_text` (`pokemon.ts:17`) | Read `effect_text ?? description`. Test in `pokeApi.test.ts`. |
| Status `abbreviation`, `color_hex`, `cure_condition`, `catch_dc_modifier` | `StatusEditor.tsx:15-25` | none outside the editor | `StatusTag` should show abbreviation and colour; feed `catch_dc_modifier` into `utils/catchFormula.ts`. Test each. |
| Skill `type`, `requirements` | `TrainerSkillEditor.tsx:14-28` | none | See B1. |
| Move `tabletop_mechanics` (range, AoE) | `MoveEditor.tsx:361-422` | only `range_type: 'self'` | See B3. Label the rest "tabletop only". |

### C2. No reference checks; renames fork
- **FIXED 5f86247..9daee25 (IDS_PLAN.md phases 1-4):** stable `hb-` ids, renames update the same doc, `ref` rule
  params with pickers, a one-time campaign migration, delete shows "used by", dangling ids are inert and shown as
  "Missing". The `pre_evolution` cycle guard and dex-number species ids are still open (IDS_PLAN "Not done").
- **What happens:** every reference is a name string, and nothing checks it (HOMEBREW_MAP §4). `saveCustom` derives the
  docId from the **name** and overwrites `id` (`db.ts:199-200`). So renaming any entry writes a new doc and leaves the old
  one, even in the Ability editor, which tells the DM the "ID is locked" (`AbilityEditor.tsx:134-141`).
- **When an entry is deleted:**
  - ability: no effect, silently (`triggers.ts:40`);
  - type: neutral, with a console warning (`TypeDictionary.ts:62-66`);
  - status: an inert badge;
  - weather / side condition / hazard: an inert name;
  - transformation item or `into`: the toggle is never offered, or the prefetch fails (`DMBattlePage.tsx:211`);
  - evolution target: a PokéAPI sprite fallback.
- **Two more defects:** a `pre_evolution` cycle recurses without a guard (`evolution.ts:315`). Rule pickers for abilities,
  side conditions, rooms, moves and skills are free text (`useDynamicList.ts:8`; `check_ability`'s
  `list_source: 'ability'` has no list), so typos are references to nothing.
- **Fix:**
  1. `saveCustom(campaignId, kind, data, docId = data.id || slug(name))`: keep the id on edit, and rename by changing
     `name` only.
  2. A `findReferences(kind, id)` scan over the campaign's custom docs and instances, run in `useHomebrewWorkspace.remove`,
     which warns before deleting.
  3. A "Broken references" list in the homebrew page.
  4. Add list sources for ability, move, side condition, room and skill.
- **Tests:** `useHomebrewWorkspace` keeps the doc id on rename; the remove() warning lists the species that use an ability;
  `getRootSpeciesName` stops on a cycle; `useDynamicList('ability')` merges custom abilities.

## D: missing tests

- **FIXED c9b4851 (harness):** `engine/__tests__/helpers/homebrewE2E.ts` runs Firestore-shaped docs -> `startHomebrewSync` ->
  `customMoveData` -> `buildCombatants` -> `resolveTurn`; `HomebrewE2E.test.ts` uses it for every gap above.
- **FIXED (next commit) for the "no test at all" ids:** `on_healing` was removed (B4); the four conditions are in
  `RuleConditionsCoverage.test.ts`; `swap_side_conditions` (official Court Change + homebrew) and `bulletproof_immunity`
  (official Bulletproof + homebrew) are in `HomebrewE2E.test.ts` D. The other bullets below are still open.

- **The production chain is untested end to end** (COVERAGE caveat). No test goes Firestore doc → `useHomebrewSync` /
  `useCustomAbilities` → `buildCombatants` → `resolveTurn`. One parameterised test per kind (A1's `HomebrewKeys.test.ts`)
  would have caught A1 and A2.
- **No test at all, official or homebrew** (from the generated RuleDictionary tables in COVERAGE.md):
  - event `on_healing`;
  - conditions `check_stat_comparison`, `check_move_action`, `check_target_is_self`, `check_damage_will_ko`;
  - actions `swap_side_conditions` (Court Change; its official entry is not named in any test) and
    `bulletproof_immunity` (no official user).

  Add a homebrewParity-style case each, or delete the id.
- **Offered but unused by official data:** condition `check_move_is_direct_damage`; actions `wonder_guard_shield`,
  `skip_every_other_turn` and `block_berry_consumption`. Each needs a homebrew test: today only `ActionReaders` proves a
  reader exists.
- **Tested only through an official entry, never by id:**
  - events on_side_condition_start, on_using_move, on_flinch;
  - 16 conditions and 38 actions (COVERAGE.md lists them under "Test naming the id: **none**").

  These are the homebrew parity tests still owed under CLEANUP_PLAN's "official vs homebrew copy" rule.
- **Entities with no homebrew engine test:**
  - rooms;
  - species evolutions / pre_evolution / learnset / catch rate / weight;
  - the trainer-skill production path.
- **Editor round-trips never asserted against the engine** (editor tests stop at `saveCustom`): every editor. The lightest fix
  is one test per editor that feeds the saved document into the registry shape `useHomebrewSync` builds and runs one rule.

## Current vs target (TARGET.md Part 1)

For each first-level branch of TARGET.md's tree: leaves that exist today (in any form) versus leaves that are missing or
only partly there.

| Branch | Exists today | Missing or partial |
|---|---|---|
| 1 Species | name, sprites, types, base stats, ability list (incl. hidden by position, `pokemon.ts:194`), weight / height, PS + homebrew tags, catch rate (stored), learnset, evolutions + conditions, nfe (derived), Mega / Primal / signature / item transformations, rule-driven `change_form` (ability, item, move and status rules, all prefetched) | slug id + dex number (homebrew id is the name slug; official instances store the dex number); gender ratio, growth rate, base friendship (homebrew always 50/50, `pokemon.ts:221`); catch rate reaching the DC (C1); forms as rows with `base_species_id` (the dead `forms[]` was removed; the model waits for the ids job); species-level innate rules; dangling checks |
| 2 Instance | nature, gender, shiny, ball, OT, level, friendship, computed stats, ability, 4 moves + PP, held item, HP, statuses, stages, `battle_state` | ids instead of names / slugs (ability_id and moves are names, held_item_id a slug, species_id a dex number); dangling-reference failure modes |
| 3 Move | type (official 18 only), category, power, accuracy, PP, priority, flags, crit ratio / always crit, rules (secondaries, field setters, `move_override`, mechanics), rolls, Magic-Missile split | target picking (B3); custom types (B2); drain / recoil / hit count as fields (rules only); max PP separate from PP |
| 4 Ability | id + name, rules (events, conditions, actions incl. passives), once per battle, copy / suppress properties, breakability via `mold_breaker_immune` | description reaching the UI (C1); a breakable flag as a field rather than a rule action; real id stability on rename (C2) |
| 5 Type | id + name, colour, defensive and offensive matchups, type immunities, status immunities | matchups against custom types and status immunities beyond 5 majors (B2); field immunities (sandstorm / hazards are weather / hazard rules with `check_type`, not type data); type rules |
| 6 Item | name, sprite, text, category, held rules, bag rules, ball rules (d20 kept), Mega Stone via the species transformation | multi-word keys (A1); price lives in campaign `itemEconomics` (Compendium), not the item; berry flag, Fling, takeLocked fields; evolution item as data (only an evolution condition string); stat modifier panel is dead (C1) |
| 7 Status | name, rules (before move, residual + order slot, modifiers), duration (fixed / rolled / before_move / ends_with_source / ends_on_own_move / ends_after_move), cure actions, immunity on types and abilities | kind major / volatile (A4); colour / abbreviation shown in battle; stacks / layers and the other StatusDurations fields (B5) |
| 8 Field | weather, terrain, room, hazard, side condition (slot conditions as side conditions with on_enter_field), rules, residual order, entry effects, layers, counts_as, strong weather, item extensions (official: Damp Rock), removal via actions | duration as entry data (C1); room and hazard events beyond passive / on_enter_field (B4); override restore (A3); one "Field" kind with a sub-kind (today three collections, one editor) |
| 9 Rules | 29 events, 59 conditions, 228 actions (58 handlers, 37 properties, 133 engine-read), formulas with tokens, rolls via `rollFor`, ActionReaders guard | an owner / scope per event that the builder respects (B4); `on_healing` dead; side / field / battle scope as data (owner exists only for damage modifiers); tests for the ids in D |
| 10 Trainer | name, player uid, party / PC, bag, Key Stone; Trainer Skills: tabletop text, rules, kind field | skill assignment, use kinds, side scope, `[trainer.*]` tokens, tiers / prerequisites as data (B1) |
| 11 Campaign | new homebrew entries per kind; overrides of official entries by name (abilities, items, statuses, moves, types, skills, side conditions, hazards; environments are broken, A3); team / wild bans, spawn rarity, biome overrides, move restraints, item economics (`db.ts:214-268`) | `hb-` ids (names are ids today); overrides as patches (today whole replacement); player visibility; house rules |
