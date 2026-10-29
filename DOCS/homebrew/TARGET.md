# Homebrew: the target architecture

This is what the homebrew system **should** be. The current state is in `HOMEBREW_MAP.md`, `COVERAGE.md` and `GAPS.md`, which are written separately. Where this doc says "today", it was checked against `src/engine/rules/RuleDictionary.ts`, `hooks/useHomebrewSync.ts` and the turn files (Oct 2026).

Binding goals (Kendon):
- As much of the battle simulator as reasonably possible is data that a DM can customise.
- Official content and homebrew go through **one** rule path. Engine code does not name moves, abilities, items or species.
- PokéAPI is the foundation; Showdown only fills gaps (`pokeApi ?? ps`). Showdown is the behaviour reference.
- The program never rolls. Chance becomes "Roll for X", and the DM enters the answer.
- The campaign decides what is allowed: team bans, wild bans, and what players see.
- Names: the tabs are **Pokédex · Moves · Abilities · Items · Types · Status · Field · Trainers**. Editors have plain names ("Move editor"). **Trainer Skills** keeps its name.

Every diagram has a `.mmd` source and a rendered `.svg` in `diagrams/`. Regenerate one with:

```bash
npx -y @mermaid-js/mermaid-cli -p <puppeteer.json with executablePath /usr/bin/chromium> \
  -i DOCS/homebrew/diagrams/target-X.mmd -o DOCS/homebrew/diagrams/target-X.svg -b white
```

---

## Part 1: the requirements tree (start from the Pokémon)

Everything in homebrew exists because a Pokémon needs it. The tree starts at the Pokémon, asks what every Pokémon has or needs (1 to 11), and then asks what each of those needs, down to concrete data fields or rule capabilities.

### How to read a leaf

Each leaf reads `name` then `SOURCE · edit · tests`.

**Source** (also the fill colour):

| Tag | Colour | Meaning |
|---|---|---|
| `API` | blue | PokéAPI. This is the foundation. |
| `PS` | orange | Showdown gap-fill. This means PS data (`ps*.json`), or official rule data the app writes from PS behaviour (abilities.ts, MoveMechanics.ts…). |
| `API ?? PS` | blue | PokéAPI first. PS only where PokéAPI has no value. |
| `APP` | grey | The app's own official data or code, where neither source covers it: bag items, the d20 catch, the stat formula, the rule engine itself. |
| `HB` | green | Exists only as homebrew/app content: type colours, Trainer Skills, house rules. |
| `DM` | purple | Entered at the table per instance or campaign: the character sheet, bans, prices. |

**edit:**
- `edit` means a DM can change it in an editor. That is the target for everything.
- `locked (reason)` means it is deliberately not editable. There are only four reasons:
  - it is a formula (the stat formula);
  - it is engine state;
  - it is a Kendon rule: Magic-Missile multi-hit, d20 catching, never rolling;
  - it is code: a RuleDictionary id needs a handler.

**Tests** (see Part 2, view F):
- `O`: official behaviour, cited to PS.
- `P`: a homebrew copy built only from data behaves the same.
- `R`: editor round-trip (save, load, the engine reads it).
- `D`: a dangling reference fails closed.

A **dashed border** means the leaf is proposed: it does not exist yet in any form.

### 0. Overview: what every Pokémon has or needs

![overview](diagrams/target-tree-0-overview.svg)

Branches 1 and 2 split **species** data (shared by every member of the species) from **instance** data (this one Pokémon). Branches 3 to 8 are the content kinds a Pokémon refers to. Branch 9 is the single rule model that makes branches 3 to 8 and 10 *do* something in battle. Branch 10 is the trainer who owns the Pokémon. Branch 11 is the campaign that allows or bans all of it.

### 1. Species (Pokédex tab, Pokémon editor)

![species](diagrams/target-tree-1-species.svg)

- **Forms are species rows with a `base_species_id`.** That covers regional forms, battle forms, Megas, Primals and the signature forms (Showdown and PokéAPI's `pokemon` vs `pokemon-species` split work the same way).
- **A transformation is a link between two species rows**, with a kind, an item id and/or a move id, and a once-per-battle limit. So a homebrew Mega is a homebrew species, plus a homebrew item, plus one transformation row. There is no special code.
- **Catch rate stays as data.** It feeds the d20 DC; it is not the official formula.
- **Species-level innate rules** (proposed) give homebrew species a behaviour that isn't an ability, such as a signature form change.

### 2. Instance (the trainer's character sheet, not a homebrew tab)

![instance](diagrams/target-tree-2-instance.svg)

- The instance stores **ids only**: species, ability, item, moves and ball. It never stores copies of their data.
- Today `species_id` holds the dex number. The target is the slug id, with the dex number kept as a label, so that forms and homebrew species have real ids.
- Stats are computed by the one formula (`calcHp` / `calcStat`). They are not edited.

### 3. Move (Moves tab, Move editor)

![move](diagrams/target-tree-3-move.svg)

- A move's **effects are rules** (secondaries, field setters, power formulas, mechanics). They are not engine branches.
- Every flag and meta field an official move has must be an editor field. Without that, the parity test `P` cannot pass for the move.

### 4. Ability (Abilities tab, Ability editor)

![ability](diagrams/target-tree-4-ability.svg)

An ability is **only** its id, text, breakability, and rules. Every behaviour is triggers + conditions + actions, including passive properties.

### 5. Type (Types tab, Type editor)

![type](diagrams/target-tree-5-type.svg)

A type carries:
- its matchups, as a chart row;
- its type immunities;
- its **status and field immunities** (Fire can't be burned; Rock takes no sandstorm damage);
- optional type rules (Grass: powder immunity), which are proposed.

These are type data, not hidden engine checks.

### 6. Item (Items tab, Item editor)

![item](diagrams/target-tree-6-item.svg)

One item kind has five roles: held, bag, ball, Mega Stone/orb, and evolution item. Each role is rules or data on the same entity. A Mega Stone does not point at a species: the species' transformation row points at the stone.

### 7. Status condition (Status tab, Status editor)

![status](diagrams/target-tree-7-status.svg)

- A status needs four things: what it is, **how long it lasts**, what it does (rules), and **what ends it**.
- Immunity lives on whoever is immune: types, abilities, items.

### 8. Field effect (Field tab, Field editor)

![field](diagrams/target-tree-8-field.svg)

- There is one kind with six sub-kinds: weather, terrain, room, hazard, side condition and slot condition (Wish, Healing Wish).
- Each has the same shape as a status: duration, rules, layers, and what ends it.

### 9. Rule (shared by everything above)

![rules](diagrams/target-tree-9-rules.svg)

- Rule capabilities are code, so they are `locked`. Each one is a RuleDictionary entry plus a handler (`ActionReaders.test` enforces the pair).
- What a DM edits is **which** rules an entity carries, and their parameters.
- Rolls are never edited away: a chance is always asked of the table.

### 10. Trainer and Trainer Skills (Trainers tab, Trainer Skill editor)

![trainer](diagrams/target-tree-10-trainer.svg)

- Trainer Skills stay tabletop text *and* gain battle rules with **side scope** (see view B2). They have a use kind: passive, once per battle, or a trainer action.
- They also get `[trainer.*]` formula tokens.
- **Today:** a skeleton exists. `active_perks` names are copied onto each combatant and read by name from `TrainerSkillMechanics`, but every trainer starts with `active_perks: []`.

### 11. Campaign: homebrew, allow/ban, house rules

![campaign](diagrams/target-tree-11-campaign.svg)

- **Homebrew** comes in two forms: new entries with `hb-` ids, and overrides that patch an official id.
- **Policy** is keyed by `{kind, id}` and covers:
  - team ban;
  - wild ban plus spawn rarity;
  - move restraint;
  - item price;
  - player visibility (proposed).
- **House rules** are proposed: campaign-wide rules with battle scope. This is the "DM-editable campaign rules" idea in CLEANUP_PLAN's open ideas.

---

## Part 2: supporting views

### A. Entity model: ids, not names

![entities: content](diagrams/target-entities-content.svg)

![entities: campaign, trainers, policy](diagrams/target-entities-campaign.svg)

**How references are stored:**
- Every reference is an `EntityRef` = `{kind, id}`. Inside a typed field it is just the `id`, because the kind is implied (`type_ids`, `move_ids`, `held_item_id`).
- The display `name` is a label and is never a key. Renaming changes nothing else.
- **Official ids** are PokéAPI slugs (`charizard-mega-x`, `flamethrower`, `leftovers`). A PS id is used only for entries PokéAPI lacks (the Ogerpon Tera forms).
- **Homebrew ids** are `hb-<firestore doc id>`. They are fixed at creation and are also the Firestore doc id.
- **Overrides** keep the official id and carry `overrides_id`. Lookups go through one function, `get(kind, id)`.
- **Rule parameters** that name an entity (status, weather, item, type, move, ability…) get a `ref` parameter type with a `ref_kind` and store the id. Today many are free `string` params (`apply_status.status_name`, `check_side_condition.condition`, `set_room.room_name`), and `useHomebrewSync` keys registries by lowercased **name**. Both break on rename. They need a one-time migration with an alias map from old name keys to ids.
- **Deleting** an entity first shows its "used by" list, built from a reverse index over all refs. The DM then either replaces the references or keeps the deletion. At runtime, an unknown id fails closed with a log line (as unknown condition ids already do). It never crashes.

### B. One rule model

![rule model](diagrams/target-rule-model.svg)

```
Rule = event (trigger) + conditions + actions, with scope + owner (+ once, order, source).
```

- Every carrier holds `rules: Rule[]`, and official data and homebrew use the exact same shape. Official rules come from the engine data files and from PS-derived rules (`ShowdownMoveRules`); homebrew rules come from Firestore. No carrier has a second path. The flat-flag path was removed in CLEANUP 3.1.
- **The scope comes from the carrier by default.** It decides *whose* rules are collected for an event:

| Carrier | Default scope |
|---|---|
| species/form, ability, held item, type, status | `holder` |
| move | `move` (only while it is being used) |
| hazard, side condition, Trainer Skill | `side` |
| weather, terrain, room | `field` |
| house rules | `battle` |

- **The owner** (Attacker / Target / Side / Any, as today) decides which side of a hit the rule acts on, like PS's `onX` / `onSourceX` / `onAllyX` / `onAnyX` handler names.
- Bag (`on_bag_use`) and ball (`on_catch_attempt`) rules sit on items but fire only through their own events.

#### B2. How a trainer-level rule reaches the trainer's Pokémon

![rule reach](diagrams/target-rule-reach.svg)

1. At battle launch, `buildCombatants` turns each of the trainer's skills into a **trainer aura**: a side source carrying `{trainer_id, skill_id, rules}`.
2. When any event fires for Pokémon P, `collectRules` gathers P's holder sources, its side's sources (side conditions, hazards, trainer auras), the field, the active move and the house rules.
3. Owner and scope filter that set, and then the conditions run with `self = P`.
4. A skill that should affect only some Pokémon says so in its **conditions**, for example "only Fire types": `check_type`.
5. An *action* skill is a queued TRAINER action that fires `on_trainer_action` (proposed).

This replaces today's name-keyed `active_perks` copy and makes "the whole side" explicit instead of copying perks per Pokémon.

### C. Battle timeline hooks

The order follows Showdown's turn and action order.

**Colours:** green = exists today as an event; yellow = exists, but as a passive action or a param rather than an event, so the target makes it an explicit event; dashed orange = proposed.

![turn timeline](diagrams/target-timeline-turn.svg)

![move timeline](diagrams/target-timeline-move.svg)

| Hook | PS equivalent | Today (RuleDictionary) |
|---|---|---|
| on_battle_start | start | **proposed**. Leads use on_enter_field. |
| on_enter_field | onStart / SwitchIn | exists |
| on_turn_start, on_form_shift | BeforeTurn | exists |
| on_transform (Mega, Ultra Burst, Tera) | megaEvo 104 | **proposed**. Transformations are data but fire no event. |
| on_switch_out | onSwitchOut | exists |
| on_bag_use / on_catch_attempt | none (app) | exist |
| on_catch_result | none (app) | **proposed** |
| on_trainer_action | none (app) | **proposed** |
| on_before_move | BeforeMove | exists |
| on_using_move, on_before_move_execution | ModifyMove / ModifyType | exist |
| on_try_move | onTry / onTryMove | partly: passive `move_fails` |
| on_try_hit | onTryHit | exists |
| accuracy | ModifyAccuracy | partly: passives `modify_accuracy`, `set_accuracy`, `cannot_miss` |
| on_modify_base_power / attack / defense / damage | onBasePower / onModifyAtk / onModifyDef / onModifyDamage | partly: passive `multiply_damage` with `step` |
| on_damage_calculation | onDamage-ish | exists |
| on_attack_hit, on_damage_taken, on_hit_taken, on_hp_drops_below, on_stat_drop, on_healing, on_protect_hit | onDamagingHit, onAfterHit… | exist |
| on_status_applied | onSetStatus / AfterSetStatus | **proposed** (today: synchronize-style passives) |
| on_after_move | onAfterMoveSecondarySelf | exists |
| on_fainting, on_foe_ko, on_ally_faint | onFaint, onSourceAfterFaint | exist |
| on_update, on_weather_change, on_side_condition_start, on_eat_berry, on_flinch | onUpdate… | exist |
| on_turn_end (+ residual_order) | Residual | exists |
| on_battle_end | none | **proposed** |

**Why explicit damage-step events?**
- The step today is a param on a passive action. The rule builder can't show "this fires at the Attack step" as a trigger.
- The planned PS handler priorities (SHOWDOWN_REFERENCE known gap) need a place to live.
- Keep `passive` for real always-on properties.

### D. Data flow and precedence

![data flow](diagrams/target-data-flow.svg)

1. **The official layer** is built per field as `pokeApi ?? ps`. Its rules come from the engine data and the PS-derived rules.
2. **The campaign layers** come from Firestore. Homebrew entries have new `hb-` ids; overrides patch official ids.
3. **One registry per kind** answers `get(kind, id)` in this order: **campaign override > campaign homebrew > official**. Ids never collide (homebrew uses `hb-`), so the order matters only for overrides.
4. **The allow/ban policy filters picking surfaces only:**
   - the compendium;
   - the team builder, learnset and wild pickers;
   - the shop.

   The **battle engine resolves with the full registry**, so a banned move already on a team still works mid-battle. Retroactive bans are an open question.
5. Editors see everything, with policy shown as badges.

The roll pipeline is unchanged and applies to homebrew exactly as to official content:

![roll pipeline](diagrams/target-roll-pipeline.svg)

### E. Editor model

![editor](diagrams/target-editor.svg)

**There is one shell for every tab:**
1. List.
2. Start: clone an official entry (new `hb-` id), override it (patch), or start blank.
3. Fields.
4. Rule builder.
5. Test/preview.
6. Validate.
7. Save.

**Each tab supplies only an `EntitySpec`:** its kind, collection, field schema, the events that make sense for that kind, and a preview harness.

| Tab | Editor | Writes kind |
|---|---|---|
| Pokédex | Pokémon editor | species (+ forms, transformations) |
| Moves | Move editor | move |
| Abilities | Ability editor | ability |
| Items | Item editor | item |
| Types | Type editor | type |
| Status | Status editor | status |
| Field | Field editor | field effect |
| Trainers | Trainer Skill editor | trainer skill |

**Shared widgets:**
- `RefPicker(kind)` always stores ids.
- TypeBadge picker, StatGrid, FlagChecklist, DurationPanel, FormulaInput, NumberInput.

**The rule builder is fed only by RuleDictionary.** A `ref` parameter renders a RefPicker over the registry, which lists official and homebrew entries together.

**The preview** is a dry run (`dryRunTurn`) against a sandbox opponent. It lists the rolls the entry asks for. For a clone it diffs the result against the official entry, which is the `P` test made visible to the DM.

### F. Test strategy

![tests](diagrams/target-tests.svg)

Every **kind × capability** (each leaf in Part 1) needs the tests in its tag:
- **O, official behaviour:** run the official entry through `resolveTurn`, with numbers checked against PS and cited.
- **P, homebrew builds the same:** a homebrew copy built only from editor-reachable data gives identical results. This extends `homebrewParity.test.ts`.
- **R, editor round-trip:** render the editor, fill it, save to a mocked Firestore, sync into the registry, and the engine reads the value.
- **D, dangling reference:** an unknown or deleted id. The validator flags it, the editor shows "used by", and the engine fails closed with a log line and no crash.

The minimum per kind:

| Kind | O | P | R | D |
|---|---|---|---|---|
| Species / forms / transformations | stats, weight, Mega, Primal, signature, form change | homebrew Mega via 3 rows | every field | type, ability, move, item, form ids |
| Move | every data field + effect family | homebrew copy per family | flags, meta, rules | type, status, field ids in rules |
| Ability | each rule family | homebrew copy (template: Prankster/Triage) | rules + breakable | refs in rules |
| Item | held, bag, ball, Mega Stone | homebrew Potion, Ball, Choice item | each role | transformation, rule refs |
| Type | chart, immunities, status/field immunities | homebrew type | chart row | defending type, status ids |
| Status | duration, countdown, residual, cure | homebrew status per duration shape | duration panel | immunity refs |
| Field | each sub-kind, duration, layers, counts_as | homebrew weather/hazard/side | all sub-kinds | counts_as, extender items |
| Trainer Skill | (no official yet) | aura reaches all own Pokémon only | skill + rules | prereq, rule refs |
| Campaign policy | n/a | n/a | ban → picker hides it | ban on a deleted id |

**Contract tests over the whole dictionary:**
- `ActionReaders` (exists): every action has a handler.
- `EventEmitters` (proposed): every event in RuleDictionary is fired somewhere.
- `RefParams` (proposed): every parameter that names an entity is a `ref` with a kind.
- A new Firestore collection also needs its `firestore.rules` case: one legit flow and one abuse.

---

## Open questions for Kendon

These are the choices this design had to assume. The recommendation comes first in each.

1. **Override or only clone?** The design lets a campaign **override** an official entry campaign-wide, as a sparse patch on the official id, so PokéAPI updates still flow to untouched fields. This already happens implicitly today by name in `useHomebrewSync`. The alternative is clone-only (the official entry is never changed and the DM swaps in a copy). Is overriding allowed?
2. **Are Trainer Skills per-trainer or per-class?** The design has learned skills per trainer plus an optional `TRAINER_CLASS` skill tree. Do classes exist, or is it one shared tree?
3. **Do players see homebrew they haven't met?** The proposal is a per-entry `visibility`: listed, discovered or hidden. Should the default for homebrew be "discovered" (it appears once seen in battle)?
4. **Do bans apply retroactively?** The design makes bans gate picking only, so a banned move a Pokémon already knows still works. Should the DM instead be warned and the move blocked in battle?
5. **House rules:** should there be campaign-wide battle rules (scope `battle`: "all crits ×2", "no weather")? CLEANUP_PLAN lists this as an open idea, not planned.
6. **Sharing homebrew across campaigns:** homebrew is per campaign today. Is a DM library with export/import to other campaigns wanted, or is copy-per-campaign enough?
7. **Migration of saved data:**
   - moving instances from dex-number `species_id` to slug ids;
   - moving registries and rule params from names to ids.

   This touches saved Firestore data. Run it as a one-time migration with an alias map, or read both shapes forever?

## Decisions (Kendon, 2026-10-22)
1. **Official entries can be overridden partially, campaign-wide.** An override stores only the fields the DM changed; every other field stays official. If the official data changes later, the untouched fields follow it.
2. **Trainer Skills: undecided.** They could become classes, races, bonuses or similar; Kendon will flesh this out later. For now keep them as rule carriers on the trainer, without committing to a class or tree structure.
3. **Players see homebrew once they've discovered it.** An entry appears in their compendium after they've encountered it, and the DM can override this per entry (listed or hidden).
4. **Bans stop picking and learning only.** A Pokémon that already knows a banned move can still use it in battle.
5. **Campaign house rules: YES.** They are a homebrew section of their own, stored as data (for example: no weather, crits ×2, level cap 50). They run through the same rule model, at campaign or battle scope.
6. Still open: whether homebrew can be shared across campaigns as a DM library. (Saved data moves from names and dex numbers to ids through the versioned campaign migration: IDS_PLAN.md.)

## Decisions (lead, 2026-10-23, IDS_PLAN phase 6)
7. **Forms are species rows.** An official form is PokéAPI's `pokemon` row (`raichu-alola`, `charizard-mega-x`) and its base is its species' default variety (`officialBaseOf`); a homebrew form is a Pokédex entry with `base_species_id` (an official or homebrew species, picked in the Pokémon editor's "Form of"). Megas, Primals, regional and battle forms keep the existing transformation rows and `change_form` rules; rules with "include its forms" count a form through its base link.
8. **A ban covers exactly the species row it is set on.** Banning Raichu does not ban Raichu-Alola or a homebrew form of Raichu; each form has its own team/wild ban toggles, and the form editor says so. This keeps bans one-key-one-entry (policy keyed by id) and lets a DM allow only a regional form.

## Decisions (Kendon, 2026-10-23): item filter groups
9. **Item filter groups follow the in-game bag pockets** (`src/utils/itemGroups.ts`, one module for the compendium filter and the Item editor). Two placements were confirmed:
   - **Z-Crystals go under Held item.** A Pokémon must hold one, like a Mega Stone, even though PokéAPI files them in its key pocket.
   - **Resist berries (Occa etc.) go under Berry.** That is their in-game pocket, and every berry can be held.
   - An item belongs to one group only.

## Deferred (Kendon, 2026-10-23): battle-mechanic switches and gimmick pockets
Parked for later; not being built now. The idea, recorded so it isn't lost:
- **A "Battle mechanics" house rule per campaign** (part of Decision 5), with an on/off switch per gimmick: Mega Evolution, Z-Moves, Dynamax, general Terastallization.
- **One switch controls everything about its gimmick:**
  - the bag gets that gimmick's own pocket (a Mega Stones pocket and a Z-Crystals pocket, as Sun/Moon had a Z-Crystals pocket);
  - its items show in pickers and the compendium only when it is on;
  - its battle button (Mega Evolve) shows only when it is on;
  - what it needs to work (a Key Stone for Megas, a Z-Ring for Z-Moves).
- **Order:** Mega Evolution first, since it already works (it would default to on). Z-Moves, Dynamax and general Tera get a switch only once their mechanic is built. Today they are out of scope (`DOCS/ps-audit/FIX_PLAN.md`, "Not in scope without Kendon"); only the per-species gimmicks exist (Megas, Primal, Ultra Burst, Crowned forms, Ogerpon/Terapagos Tera).
- **If Z-Moves are built:** follow Showdown (crystal → move, the Z-power table, status Z-Move effects, signature Z-Moves) under the usual PS-parity rules.

## Decisions (Kendon, 2026-10-24): levelling and money
10. **Levelling: both systems, chosen per campaign.**
    - **Game XP:** XP after each battle with the Gen 5+ scaled formula and each species' PokéAPI growth rate, plus DM-granted bonus XP.
    - **Milestone:** the DM levels a Pokémon up with a button.
    - Both run the same level-up flow: stat recalculation, new level-up moves offered, evolution check.
    **Built (2026-10-28):** see `DOCS/homebrew/LEVELLING.md`. Campaign Settings > Levelling: Milestone (default), Party level (Decision 20) or Game XP. Every level gain (milestone Level up, Raise party level, catch sync, XP award, bonus XP, Rare/EXP Candy) runs `utils/levelUp.ts levelUpTo` through `levelUpWrite`, then the one level-up dialog (new stats, moves of every level passed with learn/forget/skip, level-up evolution offered via the Evolve wizard). XP uses the Gen VII+ scaled formula (no trainer bonus from Gen VII), Lucky Egg, high friendship and Gen VI+ Exp. Share. Only the DM changes levels and experience (firestore.rules).
11. **Money and bags: a per-campaign "Bag & money" setting.** It controls how much players may change their own bags and money. Proposed by the lead; Kendon to confirm.
    - **Open (default, like D&D):** the DM describes what's for sale; players add items and adjust their own money themselves. Every change goes into an activity log the DM can see.
    - **Shop:** the DM stocks a shop (items, price, stock; prices default to the campaign's item prices) and opens it. Players buy and sell through a shop view that adjusts bag and money together. They can't add arbitrary items.
    - **DM only:** only the DM changes bags and money; players can only view them.
    - **Enforcement:** "DM only" is enforced in firestore.rules. "Open" and "Shop" are enforced by the app plus the activity log. With no backend, the rules can't check prices, so a determined player could cheat through dev tools. The log makes that visible.
    - **Prize money** is paid after trainer battles in every mode.

## Decisions (Kendon, 2026-10-24): battle size, shinies, IVs/EVs
12. **Battles are free-roaming.** Any number of Pokémon per side, and any Pokémon can target any other. The DM decides range from the physical map. There are no slot positions. Spread moves let the DM untick targets that are out of range (default: all).
13. **Shinies keep the ×3 catch bonus** on purpose (a deliberate difference; see SHOWDOWN_REFERENCE).
14. **IVs/EVs: not now.** They may come later as an optional per-campaign setting, default off. Today stats use the app's existing fixed assumption. Nature mints are separate and allowed.

## Brainstorm (Kendon, 2026-10-24): Trainer Skills, not decided
Sources Kendon listed: class, traits, race (or similar); party-composition boosts (3+ of one type boosts that type; a full Eeveelution team; pairs like Plusle and Minun); a skill tree tied to Pokémon level. All undecided; to be discussed. See the lead's proposed model in the conversation of 2026-10-24.

## Decisions (Kendon, 2026-10-27): rests, NPC healing, shinies, encounters
15. **NPC teams return fully healed after a battle** (HP, status, PP). This is the default, with a per-NPC-trainer toggle to keep damage (e.g. a rival in a gauntlet).
16. **Rests:** the DM picks a scope (the whole party, or chosen trainers) and a type:
    - **Quick rest:** HP only.
    - **Rest:** HP and status.
    - **Full rest:** HP, status and PP (like a Pokémon Center).
    Fainted Pokémon: Quick rest leaves them fainted; Rest and Full rest revive them (lead's proposal; Kendon to confirm).
17. **Shininess is the DM's call.** It is a chance event the table rolls, so the app has no shiny rate of its own. The DM marks a wild Pokémon shiny (OUTSIDE.md 9.3).
18. **Encounters: both ways.** The DM can pick an encounter by hand, or draw from encounter pools. To avoid typing a whole region by hand, pools could be imported from PokéAPI's real encounter data and then edited (lead's proposal; design to discuss).

## Decision (Kendon, 2026-10-27): Bag & money details are all per-campaign settings
19. Decision 11's three modes (Open / Shop / DM only) are confirmed. Every detail is a DM setting per campaign, with these defaults:
    - **Shops:** one campaign-wide shop, or shops per location with their own stock. Default: one campaign shop.
    - **Selling price:** half the buy price (as in the games), or a DM-set percentage. Default: 50%.
    - **Prize money:** the games' formula (base payout × the opponent's highest level), or an amount set per battle. Default: game formula, which the DM can edit before paying.
    - **Starting money:** a campaign amount, or set per trainer. Default: campaign amount, 3000.
    - **Open-mode oversight:** log only, log with DM undo, or DM approval before changes apply. Default: log with undo.
    - **Player trading:** whether players may give each other items and money. Default: on, and logged.
    Firestore-rules enforcement is limited to what rules can check without a backend: DM only, the approval queue, and trading on or off.
    **Built (2026-10-28):** see `DOCS/homebrew/BAG_MONEY.md`. Prize money follows the games: the level of the opponent's **last** Pokémon, not the highest (Bulbapedia "Prize money"); base payout default ₽100 (Gym Leader, Gens II-III) until trainer classes exist.

## Decisions (Kendon, 2026-10-28): party level and level sync
20. **No grinding: caught Pokémon join at the party level.** In the Party level levelling mode (CONVERSION_DRAFT §2, a third mode beside game XP and milestone from Decision 10), a newly caught Pokémon is raised to the party level straight away through the shared level-up step.
    Lead's defaults, made in the same no-grind spirit; Kendon can overrule:
    - **Boxed Pokémon follow the party level too.** Every Pokémon a player owns is at the party level, so swapping from the PC is never a penalty.
    - **Evolution under level sync:** when a sync or milestone carries a Pokémon past its evolution level, evolution is offered right away (the player may decline, as in the games). Level-up moves skipped over are offered in one combined list.
    - **Opponents:** wild and NPC levels default to the party level, and the DM can set an offset (e.g. −3 or +2) per encounter.

## Decisions (Kendon, 2026-10-28): encounters
21. **Bans control where things appear in search, not whether they exist.** A Team ban hides a Pokémon from team pickers, and a Wild ban hides it from wild pickers and encounter pools. DM pickers have a "Show hidden" switch, so the DM can still build a Mega Charizard boss. Players never get that switch.
22. **The campaign roster is a better screen for the same bans,** grouped by evolution line, with bulk actions. It is not a separate list.
23. **Encounter data comes from Bulbapedia for all generations** (see DATA_SOURCES.md, Exception).
24. **Encounter design:** regions → locations → sections, with habitat-filtered pools.
    - **Section conditions** (time of day, weather, season) are optional.
    - **Levels** are relative or fixed per section; the default follows the levelling mode.
    - **Rarity** has a campaign default per species and a per-section override.
    - **Regions** can be saved as templates for reuse across campaigns.
    Full design: DOCS/encounters/DESIGN.md. Nothing is built until Kendon signs it off.

