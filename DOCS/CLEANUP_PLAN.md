# Cleanup plan: bloat, duplication and hardcoded battle logic (Oct 2026)

A read-only audit taken after the Showdown parity effort finished (`DOCS/ps-audit/FIX_PLAN.md`, "Audit complete").
It was taken at commit `844ce57`, and line numbers drift as you edit, so re-grep before acting on a citation.
The earlier bloat audit (`~/Projects/pokemon-dnd-app-wt/AUDIT_FINDINGS.md`, E1–U13) is mostly done: there is one
rule engine, Redux is gone, `db.ts` is generic, there is one `TYPE_COLORS`, and dialogs go through `useDialogStore`.
Nothing below repeats a finding from it that has been fixed.

**Goal for every item** (Kendon's priority): the battle simulator should be as data-driven as possible.
- Official content runs through the same rule path as homebrew (`rules/RuleEvaluator.ts`, `RuleDictionary.ts`,
  `data/*.ts`).
- Every capability the engine has should be reachable from a homebrew editor.

Behaviour must not change unless an item says it is a bug fix.

## Progress (Oct 14, 2026: Waves 1-4 done, Wave 5 done except visual checks; see the Wave 4 and Wave 5 bullets)

Full suite at 4503951: 1,823 passed; the only failures are the 38 baseline ones (useThemeStore,
storybook-runner). tsc 0 errors, `npm run build` passes, `npm run test:rules` 8/8 (last run at 84dc7c0; no
rules change since). Not pushed, unsigned (`--no-gpg-sign`).

- **Wave 1: done.** 1.1 dcba726, 1.2 6584e2d, 1.3 498c36a, 1.4 0ea5d81, 1.5 cbf27cd, 1.6-1.8 4c27e1a.
  - 1.1: the `defiant_trigger` block was reachable only through a hand-written passive `defiant_trigger` action (one
    Wave7Lows homebrew test used it). The test now uses the rule a DM can build: `on_stat_drop` -> `modify_stat`.
  - 1.2 also removed `regenerator_heal`, `shed_skin_cure` and `ignore_target_stat_stages`, which had no reader
    either. The new `engine/__tests__/ActionReaders.test.ts` fails if an `ACTIONS` id has no reader.
  - 1.6: the local, untracked `.kilo/kilo.json` (MCP config) is left on disk, and `.kilo/` stays in `.gitignore`.
    There is no root CLAUDE.md or AGENTS.md, and nothing else referenced the removed trees.
- **Wave 2: done.**
  - 2.1 3fd4c2f, 2.2 12fc92e, 2.3 ccaec1d, 2.4 b281912, 2.5 5511f0b, 2.6 0ef6138, 2.7 + 2.8 328087a, 2.9 15c8378,
    2.10 9d11a07, 2.11 f673d3d, 2.12 e15c5fe, 2.13 e9214eb + dcf09fa, 2.14 ccb12da, 2.15 c7f89bd.
  - Data factories (2.1, 2.2, 2.4) were checked with the registry snapshot: byte-identical JSON. 2.3 changed only
    the five alias keys.
  - **Behaviour changes, all approved or bug fixes:**
    - 1.5: roll keys for Static, Flame Body, Poison Point, Cute Charm and Effect Spore now use the generic
      `willTriggerAbilityStatus_` shape.
    - 2.3: every spelling `statusId` knows now finds a status's rules (e.g. 'toxic'). A homebrew condition named
      'Burned' no longer overwrites the official burn rules, and no longer deletes them on cleanup.
    - 2.10 (Kendon answer 3): FormulaConstants.json is gone. Only corrupt input differs: a non-numeric stat
      stage now means no stage instead of a stat of 0.
    - 2.11 (Kendon answer 4): a move that fails to load is shown as an error, never an 80-power substitute.
  - 2.5: the copies left out different sources on purpose, so each keeps its own list, now built from shared
    helpers (`heldItemRules`, `perkRules`, `statusTriggers`, `fieldRules`).
  - 2.7: RuleEvaluator's `norm`, `slug` and `bare` keep spaces and are not PS ids, so they stay.
  - 2.8: the context literals with a different default (no 'Clear', a terrain, the preview's effectiveWeather) stay
    as they are.
  - 2.9: `loseHp` and `faintNow` are closures in `executeMoveAction`. HP code outside the executor has no faint
    handling, so it stays.
- **Wave 3: 3.1-3.12 done; 3.13 is opportunistic (not started).**
  - 3.1 84d10e1 (Kendon answer 1, bug fix): homebrew and official abilities share the rule path.
  - 3.2 4b84659: Protect variants are `'<move> protected'` StatusMechanics entries (`lets_status_moves_through`,
    event `on_protect_hit`); side guards carry `broken_by_feint`. `modify_stat` / `apply_status` got `log_text`
    (the cut-off agent's stash, finished here).
  - 3.3 f97fb63: Move Forge sets critRatio / willCrit / breaksProtect / stallingMove, the missing flags and the
    moveGroups groups, and has a "Protect variant" preset; moveGroups are read through `moveHasFlag`.
  - 3.4 510581d: Harvest, Healer, Pickup, Cheek Pouch, Cud Chew, Gluttony are rules (`on_eat_berry`,
    `take_used_item`, `eat_berry_later`, `berry_pinch_threshold`, check_held_item 'Used Up a Berry').
  - 3.5 76ce1a2: Prankster, Gale Wings, Triage are `modify_priority` rules (`immune_type` for the Dark immunity).
  - 3.6 c4bbb33: Focus Energy / Dragon Cheer are `boost_critical_stage` status passives; `copied_with_boosts`.
  - 3.7 e48e6fb: Good as Gold (Immunity rule) and Electromorphosis (on_damage_taken rule).
  - 3.7 d95d200: Early Bird `status_countdown_multiplier`, Emergency Exit / Wimp Out `switch_out_below_hp`, No Guard
    `cannot_miss {applies_to}`, Flower Veil `type_guard {type, stat_drops, statuses}`, Flower Gift
    `side_stat_multiplier {stat, multiplier, weather}`. Corrosion, Dancer and Disguise already had generic data
    (`bypass_status_immunity`, `copy_move_by_flag`, `damage_shield` + change_form); only their flag fallbacks went.
    None had to stay special. `getPropertyParams` gives a property's parameters with checkDynamicProperty's gates.
    Saved flags: triggers.ts `LEGACY_FLAG_ACTIONS` swaps the flag for the official passive actions, keeping the
    saved rule's conditions. Ability-named `*_active` flags in engine code: 1 left (the `choice_lock_active` alias).
  - 3.8 202dcd0: `skip_charge_turn` (Power Herb), move-level `cannot_miss` (Toxic from a Poison type),
    `inflicted_status_turns` (Axe Kick, Psychic Noise), StatusDurations `ends_on_own_move` (Destiny Bond, Grudge, Glaive
    Rush), moveGroups `priority_blockable_field_move` and `counter` (Forewarn constants). The preview's berry-cure
    table is left for 4.8, which removes the preview's own simulation.
  - 3.9 2aff4b5: pivot_move `pass_stat_stages` / `pass_substitute` (old `pivot_type` strings read the same, no
    migration), swap_type select, Ripen = `berry_effect_multiplier` + `berry_effect` on berry actions (the ripen rule
    pairs in items.ts are gone), `boolean` in ParameterDef.
  - 3.10 73f5ff4: Poké Balls are item data: `on_catch_attempt` rules with `catch_multiplier` / `auto_catch`
    (engine/catching.ts), condition `check_species_tag` (PS pokedex tags now in psPokedex.json). Item Forge's
    "Poké Ball Catch Data" panel (BallCatchFields molecule) plus the rule builder; the catch assistant, the Bestiary
    simulator and PokeballSelect read the data. Catching stays d20.
  - 3.11 6c3e871: Environment Forge (weather / terrain / room, hazards, side conditions), Condition Clinic (with the
    StatusDurationFields panel), Trainer Skill Tree and Type Forge run on HomebrewWorkspace and can clone official
    entries. `custom_side_conditions` and condition durations (`CustomStatusDurations`, read via `statusDuration`)
    are synced. firestore.rules needed no change (the subcollection wildcard is DM-only); a rules test was added.
  - 3.12 84dc7c0: aura / Aura Break multipliers are data fractions, BIG_ROOT_MULTIPLIER, MAX_STAGE, MAX_CRIT_STAGE.
  - Removed `*_active` flags still work in saved homebrew abilities: `triggers.ts` `LEGACY_FLAG_ABILITIES` reads a
    passive holding only such a flag as the official ability's rules.
  - **Behaviour changes (PS bug fixes unless noted):**
    - 3.2: Protective Pads skip the protect punishments; Magic Guard blocks Spiky Shield; King's Shield / Silk Trap
      / Obstruct drops go through Clear Body, Mirror Armor, Mist, Defiant; Safeguard blocks Baneful Bunker /
      Burning Bulwark; `deal_damage` of a max-HP fraction is at least 1.
    - 3.4: a suppressed ability (Neutralizing Gas, Gastro Acid) runs no end-of-turn rules at all. Healer cures
      every ally with a status on one roll (no `healerTarget_` pick; same as PS in doubles). Heal Block now logs
      when it stops Cheek Pouch.
    - 3.5: Triage needs the heal flag (PS `flags.heal`); a homebrew move with only a restore_hp rule loses +3.
      `getMovePassiveParams` ignores a suppressed ability.
    - 3.7: Flower Veil blocks only major statuses and Yawn on Grass types, not confusion (PS onAllySetStatus).
    - 3.8: Power Herb does nothing under Klutz / Embargo / Magic Room; Toxic from a Poison type hits a
      semi-invulnerable target (PS hitStepInvulnerabilityEvent).
    - 3.10: the Ultra Beast check is the PS tag by species name (the old list compared species_id, the Dex number on
      PokéAPI instances, and matched any id containing "ultra"); Beast Ball is offered in the catch assistant; the
      ball line shows "x1.5 (Great Ball)" (same roll target); PokeballSelect lists all 27 official balls plus
      campaign ones.
    - 3.11: a campaign entry named like an official one (an edited Intimidate, confusion, Fire) overrides it only
      while the campaign is open; removing it puts the official one back (it used to delete it for the session).
      Environment Forge's unused "Lair Action" category is gone.
    - 3.12 (homebrew only): a saved aura of 1.33 is exactly 1.33 now (was silently 5448/4096).
- **Wave 4: 4.1-4.7 done (pure moves), 4.8 parts 1-2 done; commits c9bd869..(this doc commit) on top of 11fc1f6.**
  Full suite: 1,805 passed, the 38 baseline failures only; tsc 0; `npm run build` passes. The splits were generated
  from the TypeScript AST (statement bodies moved verbatim, only control flow rewritten), callers import the new
  modules (no re-exports), and madge still shows one cycle group (CombatantProperties / DamageCalculator / the rule
  engine; the data files, ruleHelpers and triggers left it).
  - 4.2 c9bd869: executeMoveAction -> turn/{moveRun, movePreparation, moveSetup, hitSteps, moveDamage, afterHit,
    afterMove}.ts (the cut-off agent's branch, reviewed: every early exit maps to a returned signal, the shared lets
    live on the HitLoop object). One divergence fixed: the target's log name is taken before the hit again
    (HitInfo.targetLogName; a form change during the hit renamed an unnamed target in that hit's logs).
  - 4.1 67d6fb8 + b939c47: RuleEvaluator -> ruleBasics, formula, conditions (CONDITION_CHECKS map), actions/<kind>.ts
    (ACTION_HANDLERS, one handler per action id); ENGINE_EVENTS / ENGINE_CONDITIONS in RuleDictionary. Both maps look
    ids up with Object.hasOwn, so a stored id like 'constructor' fails closed as the switch did. ActionReaders.test:
    every handler id must be a RuleDictionary action.
  - 4.3 eda4401: runTurn -> turn/{turnState, turnActions, residuals, turnEnd}.ts (9-line orchestrator).
  - 4.4 6313563: CombatantProperties -> rules/propertyActions, damageModifiers, immunity, priorityCrit.
  - 4.5 efc7ac6: DMBattlePage -> hooks/useTurnExecution + organisms/battle/FieldControls.
  - 4.6 1a73503: TrainerBattlePanel's command tabs -> organisms/battle/TrainerActionTabs (MovePicker, SwitchPanel,
    BagPanel, RunPanel).
  - 4.7 0e3c17f: utils/pokeApi.ts -> utils/pokeApi/{cache, moves, pokemon, items, evolution}.ts (9 tests' vi.mock
    paths follow).
  - 4.8 06c1e1c: the preview's Berry -> cure table is gone; it runs the held Berry's on_update rules (as the
    resolver's Update event does). aa05f62: its contact-ability table is gone; it reads the target's on_attack_hit
    apply_status rules. **Behaviour changes (Kendon answer 2, parity):** Persim Berry cures confusion in the preview,
    Cute Charm infatuates (the table said 'Confused'), homebrew status Berries and contact abilities count.
  - Functions over 400 lines: 0 in `src/engine` (executeMoveAction, evaluateRuleBlock, evaluateCondition and runTurn
    were 1,667 / 1,092 / 506 / 754). Left: UI components (DMBattlePage 751, Compendium 724, PokemonCombatCard 691,
    TrainerBattlePanel 641, PCBoxGrid 625, ...), mostly JSX.
- **4.8 part 3: done (Kendon answer 2).** c466528, cdc5348, 44501e5, 4fb5caa.
  - c466528 (step 1, PS parity): the resolver re-sorts the queue after each action, gen 8+ (PS sim/battle.ts
    runAction end: when the next queued action is a move, updateSpeed + getActionSpeed for each queued action,
    i.e. the move's priority again through ModifyPriority plus its fractional priority, Speed with Trick Room
    read live, then queue.sort by order / priority / speed; sim/battle-queue.ts prioritizeAction = order 3,
    Quash 201). `turn/turnActions.resortQueue`; Round / After You / Pledge move-ups carry order 3, Quash 201.
    **Behaviour change:** a Speed drop, Unburden, a weather Speed ability or Grassy Glide's priority now change
    who moves next in the same turn (DynamicSpeed.test.ts, hand-derived orders). Ties keep their order (PS:
    random), noted in SHOWDOWN_REFERENCE.
  - cdc5348: the preview's displays pinned first (TurnPreviewDisplay.test.ts), green on the old preview.
  - 44501e5: `turn/turnPlan.ts planTurnActions` is all that is left of the preview: the queue as the turn starts
    (priority, fractional priority, Speed, starting targets: modify_target, the Magic Missile split, Parental
    Bond, the type multiplier). TurnPreviewCalculator.ts is deleted. The resolver writes what each action did on
    its queue entry (ran, Speed, a Berry eaten, the status that stopped it, a confusion self-hit, switch / item /
    run / failure; per hit `res.outcome`: target, formula damage, crit, STAB, miss or block reason, fizzle, Follow
    Me, FAINTED, heavy-rain failure, 'Hits this slot in N turns'). `TurnResolver.previewTurn` = resolveTurn on
    copies (unanswered damage rolls at 100) plus a second run with them at 85 for the low end; the DM page's
    modal reads it (useTurnExecution.turnPreview). The pins passed unchanged on the new path. **Display fixes:**
    a locked Pokémon shows its locked move; Protect / immunities / absorbs show 0 with the reason; a failed move
    says why; the order shown is the real one; a target the old max-roll guess "knocked out" no longer sends
    later moves to its ally in the real turn; each target's line (miss, fizzle, delayed, drawn by) is shown in
    the modal (it was computed but never rendered).
- **Wave 5: done** (4fb5caa, 22748ba, 4b69a47, 1810d85, 4503951).
  - 5.1 22748ba: 244 Tailwind palette classes (197 at the audit) -> 0. index.css `@theme` holds an app accent
    palette with Tailwind v4's own values (amber -> highlight, yellow -> star, orange -> ember, red -> alert,
    purple -> arcane, cyan -> frost, indigo -> dusk, fuchsia -> orchid, blue -> ocean, ...; 70 shades), so the
    look is unchanged: the built CSS was diffed, all 157 generated rules are identical apart from the variable
    name. `bg-slate-850` (not a Tailwind colour, it generated nothing) dropped. The 6 `rgba()` literals in TSX
    are index.css variables (`--texture-*`, `--shadow-menu`, `--bg-error-tint`). Not done: a per-theme visual
    pass (light themes) of the accent shades, which predates this change; `text-white` / `bg-black/..` are not
    in the metric and stay.
  - 5.2 / 5.6 4b69a47: the two colour-picker defaults are data (PROJECT_STANDARDS §6 exception); §1 (0
    Math.random, unanswered rolls block, no dice) and §8 (about 1,380 `any` in type positions) are true now.
  - 5.3: already done by 2.11-2.13 (BattleSideColumn, SessionLoadError, useTargeting, useMoveDetails,
    useCustomAbilities shared by both pages). jscpd finds only two 7-9 line clones between the pages (queue
    cancel, which differs on purpose for RUN; the HitAllocator name map); left.
  - Large components: Compendium 793 -> 614 (CompendiumFilters, CompendiumModerationPanel), PokemonCombatCard
    762 -> 353 (battle/CombatantManagePanel, battle/CombatantActionMenu). **Fixes:** every status badge on a
    combat card showed the first status; the moderation drawer's icon button had no label and a 32px target.
  - knip 4fb5caa: 0 unused exports and 0 unused exported types (getPropertyParams, MAX_CRIT_STAGE, isCatchBall,
    ownItemSuppressed, statusTurnsKey made private; moveSecondaryStatuses removed with the preview; 12 types).
    knip still lists `vitest.shims.d.ts` (unused file) and the `playwright` devDependency: the storybook vitest
    project has no browser provider configured, so both look like leftovers; left for Kendon (deps).
- **Visual sweep: done** (Oct 15, 2026; 5951179..97f8079, desktop and a 390px phone, DM and player sessions, an
  in-browser contrast audit: oklch resolved through a 1px canvas, opacity multiplied up the ancestors, disabled
  controls skipped). Fixes by area:
  - Atoms: callers' classes win (`withOverrides`), 44px phone targets, search icons inside inputs (5951179);
    variantless Typography inherits its parent's size and colour, icon buttons labelled, hover-only controls visible
    on touch (b477309); captions/labels use --text-subtle at full opacity (50-60% opacity was ~3:1),
    --color-on-primary keeps text on primary fills readable (white on light primaries was ~2:1) (51a59d5); ghost
    buttons, dimmed tabs and controls use --text-subtle instead of opacity (dceae12, f831795); Button danger and
    the action-menu cancel use core text (f1b149f).
  - Compendium: the detail drawer is an overlay again (it had lost its fixed wrapper and rendered under the grid),
    44px source toggle, drawer tabs and close (b477309, 51a59d5); searches rank exact, prefix, then partial matches
    (7722baa).
  - Edit Pokémon: sprite and field layout, readable tabs (b477309, f831795).
  - DM battle page: the combat log stacks under the field below lg (it squeezed the field to a sliver on phones),
    invisible same-colour pills (queued action, Clear), readable action-menu tabs, the nav scrolls instead of
    overlapping, battle setup header no longer sticky over content, slot badges above sprites (dceae12); timeline
    and hover sidebar contrast (f1b149f).
  - Player battle panel: tabs, header and panel readable and 44px, queued overlay, the hit allocator wraps on
    phones (f1b149f); Bag picker wording and ×N quantity (d99b95f).
  - Turn preview: names the bag item and shows its effect in plain text (d99b95f).
  - Catch screen: a big "Roll a d20: N+" target, an honest DC breakdown (base DC from the catch rate; HP, status,
    ball, shiny factors; the modifier) instead of hardcoded -2/-5 labels that ran together, and the 27 balls as a
    44px list showing each multiplier; stacks on phones (1998060).
  - Evolution wizard: capitalised names, a dialog when the new species fails to load (9bd530c).
  - Player PC tab: always shown, view-only with a note when the DM turned box organisation off (687570a).
  - Trainer tab: badge placeholders 2.5:1 -> 8.9:1 (97f8079).
- **Functional fixes found by the sweep:** trainers link to players by account uid (`user_id`), not a typed username,
  which left players with permission-denied on every inventory/party/PC write (816ef22); players can reach and follow
  a live battle (campaign_id written at setup, room-id fallback, Join Battle, 'Round N results') (a625bf8); search
  ranking (7722baa); bag items in battle did nothing (729255c: each item's `on_bag_use` rules, inventory spent at
  Execute); the evolution wizard reset a hidden ability to the first slot (9bd530c); the campaign settings dialog
  showed an unset PC permission as off, so renaming a campaign locked players out of their PC (687570a).
- **Left:** 3.13 (opportunistic). Light themes were not swept page by page (spot checks only); Ether / Max Ether
  restore the first move that needs PP (the trainer doesn't pick the move yet). Files over 500
  lines outside data: DMBattlePage 789, TrainerBattlePanel 672, PCBoxGrid 651, CompendiumDetailDrawer 611,
  AddPokemonModal 583, PokemonEditor 570, DynamicRuleBuilder 557, plus engine TurnShared 801, conditions 643,
  DamageCalculator 612. The Wave 3 known gaps are closed: homebrew species tags (68dcd6e) and every official
  ball's catch rule (11fc1f6).
- **Registry snapshot recipe:** a throwaway vitest file plus a config outside the repo, e.g.
  `{ root: <repo>, test: { environment: 'node', include: ['<tmp>/*.test.ts'] } }`. It imports the registries by
  absolute path and compares `JSON.stringify` with a saved copy (`SNAP_WRITE=1` rewrites the copy). The same setup
  compared the two evolution builders' output before and after (2.14).

## How to run a wave

- Do the waves in order, one agent at a time, on main. Commit after each green item with `--no-gpg-sign`.
- Baseline: 166 test files, about 1,690 `it`/`test` calls. Expected failures are `useThemeStore` and
  `storybook-runner` (see the pokemon-dnd-vtt skill).
- After each item, run `npx tsc -b` and the full `npx vitest run --project app`. Run the full suite, not just the
  touched file.
- **Registry snapshot test (used by Waves 2 and 3).** Before you touch a data file, write
  `JSON.stringify({AbilityMechanics, ItemMechanics, MoveMechanics, StatusMechanics, WeatherMechanics, TerrainMechanics,
  RoomMechanics, HazardMechanics, SideConditionMechanics, StatusDurations})` to `$TMPDIR/registry-before.json`.
  - A pure refactor must reproduce it byte for byte, so add a throwaway test in `$TMPDIR` that asserts deep
    equality.
  - A data conversion (Wave 3) is allowed to change only the entries it names.
- For every hardcode→data conversion, add a parity test to `engine/__tests__/homebrewParity.test.ts`: the official
  entry, and a homebrew copy built only from rules, behave the same. The test must fail on the old code; prove it with
  `git stash push <src files>`.

## Metrics to track (before → target)

| Metric | Now (audit) | Target | How to measure | After Waves 1-2 (e9214eb) |
|---|---|---|---|---|
| jscpd duplicated lines | 3,357 (6.15%, 193 clones) | < 1,200 (< 2.5%) | `npx -y jscpd src --ignore "**/__tests__/**,**/*.test.*,**/*.stories.*,**/*.json"` | 1,153 (2.28%, 99 clones) |
| … of which in `engine/data/*.ts` | 2,521 (75% of all) | < 600 | jscpd JSON report, grouped by file | 487 |
| … of which in engine code | about 260 | < 60 | same | 63 (same script measured 143 before; it leaves out `engine/data`) |
| … of which in pages/components | about 520 | < 250 | same | 507 (536 before) |
| knip unused exports | 26 symbols in 7 files, 1 unused devDep (`chromatic`), 1 unused file | 0 (or justified in `knip.json`) | `npx -y knip --reporter compact` | 0 (35 "unlisted" `@storybook/react` story imports predate this; the package comes in through `@storybook/react-vite`) |
| Official names in engine string literals (non-data `src/engine`, mechanics only) | about 60 real checks (scanner: 335 literal hits, most of them labels) | < 15 | `$TMPDIR/cl/names.py` (below) | not measured |
| Ability-named engine flags (`*_active`) | 28 (8 of them read by nothing) | ≤ 8 | grep `'[a-z_]+_active'` in `src/engine` | 20 at 84d10e1 -> 9 at e48e6fb -> 1 at d95d200 (the `choice_lock_active` alias; tests excluded) |
| Display-name idiom `x.ability?.name \|\| x.custom_ability?.name \|\| …` | 39 copies | 1 helper | grep | 1 helper (`abilityLabel`, 0 copies left) |
| Stat formula copies | 7 | 1 | grep `2 \* base` / `STAT_*_FORMULA` | 1 (`calcHp` / `calcStat` in pokemonUtils) |
| Functions over 400 lines | 6 (`executeMoveAction` 1,667, `evaluateRuleBlock` 1,063, `runTurn` 793, `evaluateCondition` 483, DMBattlePage 1,155, TrainerBattlePanel 903) | 0 over 400 | `$TMPDIR/cl/funcs.py` (top-level declaration sizes) | not measured |
| Source files over 500 lines (excluding tests) | 23 | ≤ 15 (data files excepted) | `wc -l` | not measured |
| Tailwind palette classes (`text-yellow-400` …) outside the theme | 197 | 0 | grep `(text\|bg\|border\|from\|to\|ring)-(red\|blue\|…)-[0-9]{3}` | 244 -> 0 at 22748ba |
| Raw hex outside `index.css` | 2 (DM colour-picker defaults) | 0 or justified | grep `#[0-9a-f]{3,8}` | 2, justified in PROJECT_STANDARDS §6; rgba() in TSX 6 -> 0 |
| `any` (excluding tests) | 1,218 (PROJECT_STANDARDS says "about 800") | don't grow it; fix the number in §8 | grep | not measured |

The scanner (`names.py`) normalises every string literal in `src/engine` (excluding `data/`), `src/pages` and
`src/components` to a PS id and matches it against PS move, ability, item and species ids. Ids that are also
engine vocabulary (status names, weather, types, `protect`, `substitute`, …) are counted separately. The scratch copy
may have been pruned. If so, re-create the script from this description; it is about 50 lines.

---

## Wave 1: dead code and junk (safe)

Each item is a pure deletion. Test it with `tsc -b`, the full suite and knip.

**1.1 Dead Defiant/Competitive block.**
- Evidence: `engine/turn/TurnShared.ts:401-458`. It calls `checkDynamicProperty(c, …, 'defiant_trigger' |
  'competitive_trigger')`, but nothing provides those properties: no data, no RuleDictionary entry, no map entry.
- The real Defiant and Competitive run through their `on_stat_drop` rules (`data/abilities.ts:973`, `:1335`, read by
  the generic loop at `TurnShared.ts:461`).
- Do: delete the two hand-built `runRules` blocks (about 55 lines). Keep `stat_dropped_by_opponent` gating the
  generic loop.
- Risk: low. Test: the existing Defiant / Competitive / Mirror Armor tests.

**1.2 Dead or misleading capability entries.**
- These are offered to DMs, or derived by the Ability Forge, but no engine code reads them:
  - `friend_guard_active` (`CombatantProperties.ts:375`, `:497`, `DynamicRuleBuilder.tsx:101`,
    `abilityProperties.ts:33`, `schema/index.ts:191`). Official Friend Guard is a passive rule with
    `check_target_is_ally` at `abilities.ts:2059`.
  - `dry_skin_active` (`CP:350`, `:498`, `abilityProperties.ts:86`, `schema:239`).
  - `guard_dog_active` (`CP:496`, `abilityProperties.ts:85`, `schema:238`).
  - `forecast_active` (an action in `abilities.ts:2039`; Forecast actually works through its `change_form` rules).
  - The schema-only flags `stance_change_active`, `battle_bond_active` and `regenerator_active`, if they are present.
- Do: remove the entries. A DM who picks "Friend Guard (Reduce ally damage)" in the builder gets nothing today.
- Risk: low. A saved homebrew ability with these actions behaved as a no-op and still will.
- Test: the full suite, plus a test that `ACTIONS` contains no id the engine never reads. A small script greps each
  `ACTIONS` id for a reader.

**1.3 Dead data files and constants.**
- `engine/data/typeMechanics.json` (15 lines): imported nowhere. `TypeDictionary.ts` `status_immunities` replaced it.
  Delete it.
- `engine/data/BattleConstants.json`: 6 of its 7 keys are unused. `DEFAULT_SLEEP_WAKE_CHANCE`, `…FREEZE_THAW…`,
  `…PARALYSIS_SKIP…` and `…CONFUSION_*` were superseded by `StatusDurations` and `rollFor`. Only
  `DEFAULT_STAB_MULTIPLIER` is used (`DamageCalculator.ts:242`). Make it a named `const STAB = 1.5` in
  DamageCalculator and delete the file.
- Test: the full suite.

**1.4 knip unused exports.**
- Remove `export`, keeping the symbol where it is used internally:
  - `CombatantProperties.ts`: `damageStepOf`, `damageRuleOwner`, `poweredUpModifier`
  - `TurnResolver.ts`: `resolvePendingEntries` (one test imports it; keep the export if that test stays)
  - `battleSetup.ts`: `battleStateOf`
  - `residualOrder.ts`: `RESIDUAL_ORDER`
  - `RuleEvaluator.ts`: `moveHasSecondaries`, `setFieldEffect`, `hazardLayers`, `newStatusEntry` (`getWeight` is
    used by 2 tests)
  - `transformations.ts`: `KEY_STONES`, `trainerKey`
  - `schema/index.ts`: 9 unused zod schemas (`BaseStatsSchema` … `CampaignSchema`). Only `CustomAbilitySchema`
    (`AbilityForge.tsx:75`) and the login schemas are ever `.parse`d. Delete the unused schemas if they are only
    exported for typing (check `z.infer` users first).
- `scripts/list-unhandled-moves.mjs` shows up as an "unused file". FIX_PLAN uses it, so add `"list:unhandled"` to the
  package.json scripts rather than deleting it.
- Risk: none. Test: `tsc -b`, then knip shows 0.

**1.5 Legacy roll-key special cases.**
- Evidence: `CombatantProperties.ts:2040-2047` (`getAbilityStatusOverrideKey`) hardcodes five ability names (Static,
  Flame Body, Poison Point, Cute Charm, Effect Spore) to produce "legacy" key shapes. Everything else uses the
  generic `willTriggerAbilityStatus_<ab>_<status>_…`.
- Do: keep only the generic key, and update the key strings in the 5 tests that use the old ones (`rolls`,
  `OnHitScoping`, `ShowdownFlagAbilities`, `TurnPreviewCalculator`, `AbilitiesBacklog`).
- Risk: low. Roll answers live for a single turn, so no stored data depends on them.
- Test: the 5 files, and the "never rolls" loop in `rolls.test.ts`.

**1.6 Tracked junk (`git rm`, then update `.gitignore`).**
- `.backup_modal`: a 33 KB UTF-16 copy of an old JS modal, tracked at the repo root.
- `.firebase/hosting.ZGlzdA.cache`: a deploy cache. Add `.firebase/` to `.gitignore`.
- `.kilo/agents/*.md`: 7 files, tracked even though `.gitignore:26` ignores `.kilo/`. **Decision for Kendon** (keep or
  drop).
- `ORIGINAL_REQUEST.md`: a 2026-07 agent request log with Windows paths.
- `PROJECT.md`: stale notes from the "Compendium Prototype Refactor".
- `openapi.yml`: the 9,865-line PokéAPI OpenAPI spec, referenced by nothing.
- `src/assets/react.svg`: a Vite template asset, referenced by nothing.
- Local only, already ignored: delete `build-storybook.log`, `debug-storybook.log`, `firestore-debug.log`, `dist/` and
  `storybook-static/`.
- Risk: none for the app. Check with `npm run build`.

**1.7 Duplicate agent-config trees.**
- `.agents/` (8 skills + hooks) and `agent/` (8 agents + 9 different skills + hooks) have diverged. Only
  `PROJECT_STANDARDS.md` is a symlink in both.
- **Decision for Kendon:** keep one tree, or neither. Hermes uses `~/.hermes/skills`.

**1.8 `chromatic` devDependency.**
- `chromatic.config.json` exists, but no script calls Chromatic. **Decision for Kendon:** drop both, or add a
  `chromatic` script.

---

## Wave 2: duplication, grouped by root cause

Each item is a behaviour-neutral refactor. Each one must pass the registry snapshot test (for data) or the full
suite (for code).

**2.1 Data: ability families written out in full (1,436 duplicated lines, 55 clones, `data/abilities.ts`).**
- Families that differ only by a parameter:
  - Aerilate / Galvanize / Pixilate / Refrigerate (3×59 lines)
  - Filter / Solid Rock / Prism Armor
  - Multiscale / Shadow Shield
  - Iron Barbs / Rough Skin
  - Armor Tail / Dazzling / Queenly Majesty
  - Gooey / Tangling Hair
  - Plus / Minus
  - Mummy / Lingering Aroma
  - As One ×2, and Chilling / Grim Neigh / Moxie
  - Dark / Fairy Aura
  - Illuminate / Keen Eye / Mind's Eye
  - Dry Skin / Fluffy / Water Bubble
- Self-duplication inside one entry: Shields Down (134 lines), Schooling (95), Zen Mode, Ice Face. These are form
  rules repeated per form.
- Do: add small rule-factory functions at the top of the file, for example `ateAbility(type)`,
  `superEffectiveFilter(mult)` and `contactRecoil(frac)`, the same way `items.ts` already uses `pinchHpBerry` /
  `pinchStatBerry`.
- The Ability Forge clones the *evaluated* objects, so it is unaffected.
- Risk: low. Test: the snapshot must be byte-identical.

**2.2 Data: move families (602 lines, 26 clones, `data/MoveMechanics.ts`).**
- Thunder / Hurricane (67): rain accuracy and hitting a target in the air.
- Solar Beam / Solar Blade (51).
- Phantom Force / Shadow Force (45).
- Earthquake / Magnitude (41): hitting Dig.
- Feint / Hyperspace Hole / Hyperspace Fury (31).
- Protect / Detect (33).
- Bounce / Freeze Shock / Ice Burn.
- Guillotine / Horn Drill.
- Triple Kick / Triple Axel.
- Gust / Twister.
- Surf / Whirlpool.
- Healing Wish / Lunar Dance.
- Do: use factories, as in 2.1. Risk: low. Test: snapshot.

**2.3 Data: status aliases stored twice (180 lines, `data/statuses.ts`).**
- Evidence: `StatusMechanics` holds the same rules under two names: `burn` + `burned` (`:300`, `:344`),
  `poison` + `poisoned` (`:388`, `:412`), `badly poisoned` + `bad_poison` (`:438`, `:462`), `infatuated` +
  `infatuation` (`:490`, `:511`), `paralyzed` + `paralysis` (`:532`, `:553`).
- The lookups use the raw lowercased name, not `statusId`: `CombatantProperties.ts:763`
  (`StatusMechanics[type]`) and `:508` (`getHolderPassives`). `StatusDurations` in the same file is already keyed by
  PS id.
- Do:
  1. Key `StatusMechanics` by PS id (`brn`, `psn`, `tox`, `attract`, `par`).
  2. Look up through `statusId(type)`, falling back to the lowercased name for homebrew conditions.
     `useHomebrewSync` registers them under the lowercased name (`useHomebrewSync.ts:76`).
  3. Optionally fold `ShowdownMoveRules.ts:6-18` `PS_STATUS` / `PS_VOLATILE` and the `ruleHelpers.ts:50-93` alias
     table into one status-name module.
- Risk: medium, because statuses are matched everywhere.
- Test: `StatusAliases.test.ts`, the full suite, and a homebrew condition whose name collides with an alias.

**2.4 Data: berry, item and field families (`items.ts` 221 lines, `fields.ts` 82 lines).**
- Rowap / Jaboca / Kee / Maranga, Oran / Sitrus / Enigma, King's Rock / Razor Fang, Metal / Quick Powder, Adamant /
  Lustrous Orb, Flame / Toxic Orb, Deep Sea Scale / Tooth.
- Electric / Psychic terrain, Grassy / Misty terrain, Sun / Rain.
- Do: factories. (The Ripen doubling of every berry rule is a data-capability change; it is item 3.9.)
- Test: snapshot.

**2.5 Engine: trigger gathering written 3 to 4 times.**
- Evidence: `CombatantProperties.ts:746-786` (checkDynamicProperty), `:860-882` (getPassiveStatModifiers),
  `:1012-1030` (getDynamicStabMultiplier) and `:1512-1560` (checkDynamicAbsorption). Each one gathers ability, item
  (Magic Room / consumed), trainer perks, statuses and boss triggers by hand. `getHolderPassives` (`:503`) is a fifth,
  partial variant.
- Do: write one `collectTriggers(combatant, state, {abilityOff})` in `rules/triggers.ts` and use it in all of them.
- Risk: medium. One copy may deliberately skip a source; diff the four copies before merging them.
- Test: the full suite (MoldBreaker, MagicRoom and Embargo tests cover the gates).

**2.6 Engine: the ability display-name idiom, 39 copies.**
- Evidence: `formatAbilityName(x.ability?.name || x.custom_ability?.name || x.ability_id || 'Fallback')` appears 18
  times in `TurnMoveExecutor.ts` (e.g. `:281`, `:355`, `:465`, `:792`, `:828`, `:865`, `:1018`, `:1139`, `:1191`),
  8 in `RuleEvaluator.ts`, 8 in `TurnResolver.ts`, 3 in `TurnShared.ts`, and once each in `CombatantProperties.ts`
  and `TurnImmobilization.ts`.
- `RuleEvaluator.ts:227` already has a private `abilityName` with a **different precedence** (`ability_id` first).
- Do: export one `abilityLabel(c, fallback)` from `ruleHelpers.ts` that keeps the 39-copy precedence, and make
  RuleEvaluator use it too.
- Risk: log text. The tests assert log lines, so check that nothing changes.

**2.7 Engine: id normalisation scattered.**
- `toPsId` exists (`psMoves.ts:74`), but there are 12 inline `.toLowerCase().replace(/[^a-z0-9]/g, '')` copies,
  plus `moveSlug` (`ruleHelpers.ts:143`), `slug`, `norm` / `bare` (`RuleEvaluator.ts:224`, `:549`,
  `TurnShared.ts:777`) and `slugify` (`utils/slug.ts:2`).
- Do: use `toPsId` for comparisons and `moveSlug` / `slugify` only for stored ids.
- Risk: low. Test: the full suite.

**2.8 Engine: the engine-context literal, built 12 times.**
- Evidence: `{ session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants } }` in
  TurnPreviewCalculator (5), TurnResolver (3), DamageCalculator, turnOrder, TurnImmobilization and TurnShared.
  `getModifiedMovePriority` (`CP:1325-1331`) also normalises it inline.
- Do: add `engineContextOf(session, combatants)` in `battleSetup.ts` or `ruleHelpers.ts`.
- Risk: low.

**2.9 Engine: direct HP loss and faint handling.**
- `current_hp = Math.max(0, …)` appears 11 times (6 in TurnMoveExecutor, 2 in RuleEvaluator, 2 in the preview, 1 in
  formChange).
- The "log 'fainted!' + `addPendingFaint`" pair appears 8 times.
- Do: add a `loseHp(target, amount, ctx)` helper in `TurnShared` that clamps, records `hpUpdates`, logs and queues
  the faint.
- Risk: medium; ordering matters. Test: the faint-order tests and Wave7Lows.

**2.10 The stat formula, written 7 times.**
- Evidence: `FormulaConstants.json` `STAT_HP_FORMULA` / `STAT_OTHER_FORMULA` (used by `DamageCalculator.ts:479`,
  `:496`), `utils/pokemonUtils.ts:12`, `engine/formChange.ts:7`, `Step3Stats.tsx:24`, `:27`, and
  `utils/pokeApi.ts:666`, `:762`.
- Do: keep one `calcStat` / `calcHp` in `pokemonUtils.ts` and use it everywhere. Separately, decide whether
  FormulaConstants stays: it isn't DM-editable, so it is just indirection (see the Kendon decisions).
- Risk: low. Test: the stat tests, the Weight / formChange tests, and `formulaEvaluator.security.test.ts` (it reads
  the JSON).

**2.11 Battle pages: move prefetch done 3 times, with different fallbacks.**
- Evidence: `DMBattlePage.tsx:258-300`, `TrainerBattlePanel.tsx:89-111` and `PokemonCombatCard.tsx:112-125`.
- On a failed fetch, the DM page silently substitutes an 80-power Normal physical move (`:284`). `battleSetup.ts:24`
  `FALLBACK_MOVE` and `TurnPreviewCalculator.ts:126` (`'Tackle'`) are two more fallbacks.
- Do: add one `useMoveDetails(moveNames, roomId)` hook with one fallback, and decide whether a failed fetch should be
  shown rather than faked.
- Risk: low. Test: the page tests with a mocked `fetchMoveData` rejection.

**2.12 Battle pages: the targeting state machine, written twice.**
- Evidence: `DMBattlePage.tsx:89-206` (11 `setTargetingInfo` calls; the reset object is pasted twice, at `:176-188`
  and `:191-206`) and `TrainerBattlePanel.tsx:69-290` (6).
- The custom-ability load is also copied: `DMBattlePage.tsx:70-76` and `TrainerBattlePanel.tsx:51-57`.
- Do: add `useTargeting()` and `useCustomAbilities(campaignId)` hooks.
- Risk: low to medium. Test: the DMBattlePage / TrainerBattlePanel tests and the HitAllocator flow.

**2.13 DM page: the player and opponent columns are copy-pasted (94 lines).**
- Evidence: `DMBattlePage.tsx:1030-1082` vs `:1095-1152` (the PokemonCombatCard plus bench blocks) and
  `PokemonCombatCard.tsx:721-787`. The error and loading screens are copied between `DMBattlePage.tsx:424-453` and
  `TrainerBattlePage.tsx:181-210`.
- Do: add a `<BattleSideColumn side>` organism and a `<SessionLoadError>` molecule.
- Test: the page tests and a manual check on a phone width.

**2.14 Two evolution-tree builders in `utils/pokeApi.ts` (97 lines).**
- `buildEvolutionTreeHelper` (`:227`, used by the Compendium list via `fetchSpeciesAndEvolutionChain`) and
  `buildOfficialEvolutionTree` (`:1067`, used by the drawer via `fetchEvolutionTree`) are the same algorithm with
  the same regional / excluded / transform keyword lists.
- Do: keep one builder.
- Test: the Compendium and drawer tests, with mocked PokéAPI responses.

**2.15 Smaller UI clones.**
- `PCBoxGrid.tsx:100-180` and `:575-658` (60 lines)
- `Settings.tsx:167-285` (23)
- `CompendiumTypesTab.tsx:88-127` (23)
- `Step4Learnset.tsx` (24)
- `Step5Evolution.tsx:246-273`
- `ProtectedRoute.tsx:32-50`
- Cheek Pouch / Cud Chew heal: `TurnShared.ts:347-357` vs `TurnResolver.ts:638-645` (this one disappears in 3.4)
- `TurnShared.ts:293-305` / `:374-387`
- The `index.css` theme blocks (60 lines; acceptable, they are CSS variables per theme)

---

## Wave 3: hardcoded mechanics → data plus generic capability (biggest DM win first)

Every item ends the same way:
- the official entry becomes data;
- the capability gets a RuleDictionary entry (and an editor field where needed);
- a parity test, official vs homebrew, that fails on the old code.

Real name checks in engine code, after filtering out log labels (about 60, by file):
- TurnMoveExecutor: 14
- CombatantProperties: 9
- RuleEvaluator: 8
- TurnResolver: 6
- TurnShared: 6
- ShowdownMoveRules: 2
- TurnPreviewCalculator: 2
- accuracy: 1
- ruleHelpers: 1
- plus the catch UI: 3 files

There are also 28 ability-named `*_active` flags whose behaviour (and numbers) is coded in the engine, and 31
`statusId(x) === '<volatile>'` checks across 11 files.

**3.1 Homebrew and official abilities take different property paths. Unify them on the rule path.** *(Largest parity
win; touches every homebrew ability.)*
- Evidence: `checkDynamicProperty` (`CombatantProperties.ts:674-744`) first reads **flat flags** on the ability or
  item document (`ability[propName]`, `status_immunities`, `stat_drop_immunity`, `block_intimidate`,
  `intimidate_boost_*`).
- Only homebrew documents carry those flags. The Ability Forge derives them from the passive rules on save
  (`utils/abilityProperties.ts`, about 60 boolean fields in `schema/index.ts:~180-245`). Official data has none:
  `abilities.ts` contains zero flat flags.
- So a homebrew ability takes a path that **ignores the rule's conditions**. For example, a passive `magic_guard`
  gated to rain becomes unconditional. Official abilities never take that path.
- `ACTION_TO_PROPERTY_MAP` (`CP:439-499`) is 60 entries, about 52 of them identity mappings, plus 4 aliases
  (`suppress_weather` / `suppresses_weather`, `survive_fatal_hit` / `sturdy_survival`, `trap_opponents` /
  `shadow_tag_trap`, `choice_lock` / `choice_lock_active`). `FLAG_ACTIONS` (`abilityProperties.ts:7-30`) restates it,
  including oddities such as `attack: 'tablets_of_ruin_active'`.
- Do:
  1. Probe first: write a `$TMPDIR` test with a conditional homebrew passive. If it fires unconditionally, the
     removal is a bug fix.
  2. Stop deriving flags in the Ability Forge.
  3. Delete the flat-flag branch, the identity map and the flag schema fields. Keep the aliases as rule-id aliases in
     one place.
  4. Old saved documents still have their `triggers`, so the rule path covers them. Check every `FLAG_ACTIONS` key
     has a rule-path reader.
- Risk: medium to high. Tests that build `custom_ability: { status_immunities: [...] }` directly
  (`StatusAliases.test.ts:113`, `HomebrewProperties.test.ts:53`, `:68`) must switch to rules.
- **Decision for Kendon:** whether type-level `status_immunities` on custom *types* (TypeForge) stays a flat field. It
  is a type property, not an ability one, so the recommendation is yes.

**3.2 The Protect family is a status-name `if` chain.**
- Evidence: `TurnMoveExecutor.ts:940-990`.
  - `protectKind.includes('kingsshield' | 'obstruct' | 'silktrap' | 'burningbulwark')` decides "status moves go
    through".
  - A second chain applies the contact punishment: Spiky Shield 1/8 HP, Baneful Bunker poison, Burning Bulwark burn,
    King's Shield Atk −1, Silk Trap Spe −1, Obstruct Def −2.
- `:1237` hardcodes `['Crafty Shield', 'Mat Block', 'Quick Guard', 'Wide Guard']` as the guards Feint breaks.
- Do:
  1. Give each protect status data in `StatusMechanics`: a `lets_status_moves_through` property and `on_protect_hit`
     rules (an event with `contact` gating, using the existing `deal_damage` / `apply_status` / `modify_stat`
     actions).
  2. Add a `broken_by_feint` passive on the side conditions in `fields.ts`.
  3. Add an RuleDictionary entry, and a MoveForge preset ("Protect variant").
- DM win: homebrew Protect variants become possible (today impossible without code).
- Risk: medium. Test: the existing Protect-family tests (ShowdownMoveData, Wave 1), plus a parity test with a
  homebrew "Thorn Shield".

**3.3 MoveForge can't reach engine capabilities that only PS data provides.** (Capability gap (b).)
- `critRatio` / `willCrit`: read at `CP:1363-1366`. No MoveForge field, so a DM can't make a high-crit move.
- `multihit`: `battleSetup.ts:236` reads the PS field. The `multi_hit_move` rule exists; check that MoveForge's rule
  builder offers it.
- `breaksProtect`: `TME:1229`, `:1237`. PS only. `bypass_protection` goes through Protect but doesn't *remove* it.
- `stallingMove`: `TME:490` (`moveData.stallingMove ?? ps`). There is no editor field, so a homebrew Protect has no
  stall counter.
- The `sleepusable` flag: `moveHasFlag` supports it (`ruleHelpers.ts:159`), but `MoveForge.tsx:67-83` `MOVE_FLAGS`
  omits it, which is why Snore / Sleep Talk can't be copied. Also omitted: `ohko` and the moveGroups groups
  (`direct_damage`, `self_destruct`, `ability_overwrite`, `ability_swap`, `ignores_priority_block`,
  `ice_recovery_weather`).
- Do: add these fields to MoveForge and normalise `move.critRatio` / `move.willCrit` / `move.breaksProtect` /
  `move.stallingMove` on homebrew moves.
- Risk: low; the fields are additive. Test: a MoveForge test plus a parity test per field.

**3.4 End-of-turn ability blocks coded in the resolver.**
- Evidence: `TurnResolver.ts:625-700`: Cud Chew (`:626`), Cheek Pouch (`:638`), Harvest (`:651`; 50%, or always
  in sun), Pickup (`:669`), Healer (`:682`; 30%). Also `TurnShared.ts:330-360`: Gluttony, Cheek Pouch and Cud Chew
  at berry use.
- Each one is a `*_active` flag plus engine code with fixed numbers.
- Do: write them as residual rules in `abilities.ts`, using the existing actions:
  - Harvest: `check_weather` OR `check_chance` 50, then `restore_item`.
  - Healer: `check_chance` 30, then `cure_status` on an ally.
  - Cud Chew: `eat_berry` next turn.
  - Cheek Pouch: an `on_eat_berry` heal.
  - Pickup: needs a new `take_used_item` action.
  - Ordering comes from `residual_order` / `residual_sub` (data/residualOrder.ts).
- DM win: DMs can make "Harvest in rain" or "Healer 50%".
- Risk: medium; residual order and roll keys (`harvest_`, `healer_`) must stay the same.
- Test: the existing residual-order tests and rolls tests, plus a parity test for each.

**3.5 Priority bonuses as named flags.**
- Evidence: `CombatantProperties.ts:1336-1342`. `gale_wings_active` checks for a Flying move at full HP (+1),
  `prankster_active` for a Status move (+1), and `triage_active` for a heal (+3).
- `modify_priority` + conditions already exists (`:1344`). `TME:1002` reads `prankster_active` for the Dark-type
  immunity.
- Do:
  1. Express each as `modify_priority` with `check_move_type` / `check_hp_percent` / `check_move_category` /
     `check_move_flag` (all of these exist).
  2. Give the boost a `tag: 'prankster'` parameter that the Dark immunity reads.
  3. Drop the three flags and their RuleDictionary entries (`RuleDictionary.ts:438-439`).
- Risk: low. Test: `homebrewParity.test.ts:95` (Prankster / Triage) is the template; add Gale Wings.

**3.6 Crit stages from statuses are hardcoded.**
- Evidence: `CP:1369-1371` (`'focus energy'` +2, `'dragon cheer'` +1, or +2 for Dragon types).
  `RuleEvaluator.ts:1198` `copyCritVolatiles` lists `focusenergy` / `dragoncheer` / `laserfocus`.
- Do: give `StatusMechanics` passive `boost_critical_stage` rules (Dragon Cheer with `check_type`), and read them via
  `getHolderPassives` instead of `getPassiveActionParameters`. Add a status flag `copied_with_boosts` for Psych Up /
  Transform / Costar.
- DM win: homebrew crit-raising statuses.
- Test: the crit tests, plus a parity test with a homebrew "Sharpened" status.

**3.7 Single-ability engine flags whose behaviour is fixed in code** (convert in this order, by DM payoff):

| Flag | Read at | Generic replacement |
|---|---|---|
| `corrosion_active` | `CP:1868` | `bypass_status_type_immunity {status}` |
| `early_bird_active` | `TurnImmobilization.ts:95`, `TurnPreviewCalculator.ts:240` | `status_countdown_multiplier {status, mult}` |
| `emergency_exit_active` | `TurnShared.ts:239` | `switch_out_below_hp {threshold}` (on_hp_drops_below exists) |
| `electromorphosis_active` | `TME:1282` | `on_hit_taken` → `apply_status` Charge (data only) |
| `good_as_gold_active` | `TME:1016` | `status_move_immunity {from: 'others'}` |
| `no_guard_active` | `TME:874-875`, `accuracy.ts:107` | `cannot_miss {both_sides: true}` |
| `flower_veil_active` | `CP:1699`, `:1842` | `ignore_stat_drops` + `protects_allies` + a type gate |
| `flower_gift_active` | `CP:998` | passive `modify_stat` on allies gated by weather |
| `dancer_active` | `TME:1712` | `copy_move_by_flag {flag: 'dance'}` (`copy_move_by_flag` already exists) |
| `disguise_active` | `TME:1128` | `absorb_hit_once` + `change_form` (Ice Face already does this through data) |
| `gluttony_active`, `cheek_pouch_active`, `cud_chew_active` | see 3.4 | see 3.4 |

Each one is its own commit with a parity test. Keep a flag whose replacement would need PS-specific code; note it in
SHOWDOWN_REFERENCE.

**3.8 Moves and items by id in engine code.**
- `TurnMoveExecutor.ts:538`: `held_item_id === 'power-herb'`. Use an item passive `skip_charge_turn {consume: true}`.
- `accuracy.ts:106`: Toxic never misses when the user is Poison type. Use a MoveMechanics rule
  `cannot_miss {if_user_type}`.
- `ShowdownMoveRules.ts:83`, `:85`: Axe Kick's confusion minimum of 3 and Psychic Noise's 2-turn Heal Block. Put the
  parameters on the MoveMechanics entries.
- `CP:1407`: Perish Song / Flower Shield / Rototiller are excepted from the Dazzling family. Add a moveGroups.json
  group.
- `TurnResolver.ts:310`: Destiny Bond / Grudge / Glaive Rush end when the user moves. Use a StatusDurations
  `ends_on_own_move`.
- `RuleEvaluator.ts:2006-2009` (Forewarn): OHKO=150, Counter / Metal Burst / Mirror Coat=120, power 1=80. Use a
  moveGroups `counter` group and named constants (PS forewarn).
- `TurnPreviewCalculator.ts:202-207`: a hardcoded berry→cure table (`chesto`, `cheri`, `pecha`, `rawst`, `aspear`,
  `lum`), while `items.ts` already has these rules. Run the item's rules, or drop it (see 4.8).
- Risk: low each. Test: a parity test each.

**3.9 Rule parameters compared against names.**
- `pivot_move.pivot_type` is a free `string` (`RuleDictionary.ts:537`), matched against `'baton-pass'` /
  `'shed-tail'` at `TME:613`, `:1418-1420` and `TurnResolver.ts:854`. Replace it with booleans `pass_stat_stages` and
  `pass_substitute` plus `hp_cost_percent`.
- `swap_stats_move.swap_type` is a free string matched against `'attack_defense'` / `'power_shift'` (`TME:1438`).
  Make it a `select`.
- Ripen: every berry has an "Equal To / Not Equal To `ripen_active`" pair of rules (`items.ts:25-102`, `:524-581`,
  `:873-1162`, about 24 duplicate rules). Replace them with one `berry_effect_multiplier` passive that the berry
  actions read.
- `ParameterDef.type` (`RuleDictionary.ts:12`) lacks `'boolean'`, though 25 parameters use it. Fix the type.
- Risk: low; migrate saved homebrew `pivot_type` strings on load.

**3.10 Catching: ball data is hardcoded in three places.** (The d20 system is a deliberate exception; customising
balls is not.)
- `molecules/PokeballSelect.tsx:5-9` lists 15 ball ids.
- `CatchAssistantModal.tsx:36-45` holds names and bonuses, `:61` a list of Ultra Beast species, and `:123`, `:137-140`
  the DC text and options.
- `utils/catchFormula.ts:66`, `:87` single out Beast Ball and Master Ball by name.
- Do: put ball data on items (`catch_bonus`, `auto_catch`, `bonus_vs_tag: 'ultrabeast'`). Take the Ultra Beast tag
  from PS pokedex tags (`psPokedex.json`). Let ItemForge set the fields.
- DM win: custom balls.
- Test: the catchFormula tests and the CatchAssistantModal tests.

**3.11 Editors and registries a DM can't reach.**
- `SideConditionMechanics` (`fields.ts:778`) isn't synced by `useHomebrewSync.ts:74-89`, so there are no custom side
  conditions (Tailwind-likes, Wish-likes).
- `StatusDurations` (`statuses.ts:70`) can't be edited in ConditionClinic, so a custom status can't set turns, a
  rolled range, `ends_with_source` or `before_move` countdown.
- EnvironmentForge, ConditionClinic, TrainerSkillTree and TypeForge don't use `useHomebrewWorkspace`. They can save
  a new entry, but they can't list, clone or edit official ones; for example, a DM can't start from official Rain.
  They also share 24-line header and save clones (jscpd).
- Do: move all four onto `HomebrewWorkspace` (as Item / Move / Ability Forge already are), add a durations panel,
  and sync side conditions.
- Risk: low to medium (Firestore shape). A new collection (`custom_side_conditions`) needs `firestore.rules` plus a
  rules test.

**3.12 Magic numbers.**
- Big Root `5324/4096` appears 3 times (`RuleEvaluator.ts:1313`, `:1323`, `:2221`). Make it a named constant or a
  parameter default.
- Aura: `CP:1197-1206` detects "official" by sniffing `multiplier ≈ 1.33` and then swaps in 5448/4096 (or 3072/4096
  under Aura Break). Make the default parameter the exact fraction string `'5448/4096'` (`parseMultiplier` already
  supports fractions) and give `aura_break` its own multiplier.
- Spiky Shield 1/8 moves into data with 3.2. Fake-move fallbacks with 80 power: see 2.11.
- Inline ±6 stage clamps and the crit-stage clamp of 4 (`CP:1372`): name them `MAX_STAGE` and `MAX_CRIT_STAGE`.
- The PS arithmetic in `psModify` / `chainModifiers` (4096, 2048) is fine as it is.

**3.13 Volatiles handled in engine code (opportunistic, not a wave goal).**
- There are 31 `statusId(x) === '<id>'` checks (`slp`, `yawn`, `substitute`, `lockedmove`, `lockon`, `flinch`,
  `disable`, `destinybond`, `encore`, `torment`, `stall`, …), across RuleEvaluator (8), TurnMoveExecutor (7),
  TurnResolver (4), CombatantProperties (4) and 7 other files.
- These are core PS conditions. Convert one only when a DM would plausibly want a variant (Encore and Torment are
  candidates).

---

## Wave 4: file splits and structure

Each item is a pure move or extract: no logic edits in the same commit. Test with `tsc -b`, the full suite and a
circular-import check (`npx madge --circular --extensions ts src/engine`).

**4.1 `rules/RuleEvaluator.ts` (2,767 lines, 173 KB).**
- `evaluateRuleBlock` is one 1,063-line `switch` with 116 cases (`:1207`).
- `evaluateCondition` is 483 lines (`:483`), `applyRuleResult` 216 (`:2381`), `evaluateFormula` 105 (`:314`).
- `ENGINE_EVENTS` and `ENGINE_CONDITIONS` (`:87-224`) are dictionary *data* living in the evaluator.
- Do:
  - Move the conditions to `rules/conditions.ts`.
  - Split the actions into `rules/actions/{damage,status,stats,items,field,abilities,moves}.ts` as one
    `Record<actionId, handler>` map.
  - Move `ENGINE_EVENTS` / `ENGINE_CONDITIONS` into RuleDictionary.
  - RuleEvaluator keeps `runRules` / `broadcastBattleEvent` / `evaluateRuleBlock` as a dispatcher.
  - Bonus: a test can then assert that the keys of the action map equal the RuleDictionary ids, which closes (b)
    permanently.

**4.2 `turn/TurnMoveExecutor.ts`: `executeMoveAction` is a single 1,667-line function (`:106-1772`).**
- Split it along PS `runMove` / `useMove` / `trySpreadMoveHit`:
  1. preparation (locks, choice, Assault Vest, PP, called moves: `:106-505`)
  2. charge / self-destruct / recoil / substitute (`:507-645`)
  3. per-target hit steps (protect, guards, immunities, absorb, accuracy: `:730-1090`) → `turn/hitSteps.ts`
  4. damage and per-hit effects (`:1090-1230`)
  5. after-hit reactions (contact abilities, Color Change, Perish Body: `:1280-1380`)
  6. after-move (pivots, Dancer, crash damage, items: `:1380-1772`)
- Do it after 3.2 and 3.7, which remove much of the content. Highest risk in the plan; take one extraction per
  commit.

**4.3 `TurnResolver.ts`: `runTurn` is 793 lines (`:145`).**
- Split it into start-of-turn (`:175-235`), the action loop (`:236-510`), residual collection (`:511-850`, →
  `turn/residuals.ts`) and post-turn (`:850-937`).

**4.4 `CombatantProperties.ts` (2,055 lines).**
- `ENGINE_PROPERTY_ACTIONS` (`:29-405`, 377 lines) is dictionary data. Move it to `rules/propertyActions.ts`,
  imported by RuleDictionary.
- Split the rest into `immunity.ts` (isImmuneToStatus, 126 lines; type interception; semi-invulnerability),
  `priorityCrit.ts`, and `damageModifiers.ts`.

**4.5 `pages/DMBattlePage.tsx`: one 1,155-line component.**
- After 2.11–2.13, extract `useTurnExecution` (dry-run, roll answers, save: `:619-700`) and `FieldControls` (round,
  weather, terrain, hazards).

**4.6 `organisms/battle/TrainerBattlePanel.tsx`: one 903-line component.**
- Split it into an action bar, a move picker, item targeting and a switch dialog.

**4.7 `utils/pokeApi.ts` (1,255 lines).**
- Split it into `pokeApi/{cache,moves,pokemon,items,evolution}.ts`, keeping `pokeApi.ts` as an index only if callers
  need it. Better: update the imports.

**4.8 `TurnPreviewCalculator.ts` (509 lines) is a second simulator.**
- It re-implements berry cures (`:185-215`) and the pre-move sleep / paralysis / confusion / love checks
  (`:216-322`) that `TurnImmobilization` owns. `resolveTurn` already has `dryRunTurn` on JSON copies.
- **Decision for Kendon:** shrink the preview to ordering and targeting and let the dry run supply everything else,
  or keep the duplication. Recommendation: shrink. Each duplicated check is a future parity bug.

**4.9 Data file format.**
- `abilities.ts` (8,652 lines) and `MoveMechanics.ts` (4,839 lines) are pretty-printed JSON inside TS. After 2.1–2.2,
  optionally reformat them one rule per line. They are CRLF vs LF respectively, so normalise in the same commit.
  Cosmetic.

---

## Wave 5: UI and atomic design

**5.1 Palette classes bypass the theme.**
- 197 Tailwind palette classes (`text-yellow-400`, `bg-red-500`, …) in TSX. The top files are:
  - PCBoxGrid: 40
  - TrainerBattlePanel: 21
  - TurnResolutionModal: 15
  - DMBattlePage: 10
  - PokemonCombatCard: 10
  - DynamicRuleBuilder: 10
  - TrainerManager: 8
  - PokemonMovesTab: 7
  - CatchAssistantModal: 7
  - AbilityForge: 6
  - EditPokemonProfile: 6
  - CompendiumCompareTab: 6
- There are also 8 `rgba(` literals (PCBoxGrid 4, CampaignNavigation 2, Login 1, ConditionClinic 1).
- Do: map each class to an `index.css` token (`--color-warning`, `--color-danger`, …), adding tokens where needed.
- Test: visual checks in every theme, light and dark (the themecheck recipe in the skill), plus AA contrast.

**5.2 Raw hex.**
- Only 2 remain: `ConditionClinic.tsx:18` (`'#ef4444'`) and `TypeForge.tsx:21` (`'#ffffff'`). Both are default values
  for a colour the DM picks.
- Do: read the defaults from a CSS variable via `getComputedStyle`, or accept them as data, which is the
  recommendation. Note the exception in PROJECT_STANDARDS §6.

**5.3 Pages holding reusable UI.**
- The DM page's side columns, bench and error screens (2.13).
- DMBattlePage and TrainerBattlePage should share `BattleSideColumn`, `SessionLoadError`, `useTargeting` and
  `useMoveDetails` (2.11–2.13). After that, the only differences between the two pages should be permissions and
  the DM-only controls.

**5.4 Atoms and molecules.**
- Clean: no atom imports a molecule, organism, store or Firebase.
- Molecules: `ItemCard` imports a schema *type* (fine) and `MoveButton` imports `TYPE_COLORS` (fine).
- `PokeballSelect` carries domain data (the ball list); it moves to item data in 3.10.
- No action beyond 3.10.

**5.5 Homebrew editors.** These are covered by 3.11 (moving the four editors onto `HomebrewWorkspace`).

**5.6 Standards bookkeeping.**
- Update the `any` count in PROJECT_STANDARDS §8 (1,218, not "about 800").
- §1 still says "33 `Math.random()` calls"; there are now 0 in battle code. Make it true.

---

## Decisions needed from Kendon

1. **3.1:** remove the flat-flag path for homebrew abilities. This is a behaviour change: conditional homebrew
   passives start respecting their conditions. Do you approve treating it as a bug fix?
2. **4.8:** shrink TurnPreviewCalculator to ordering and targeting and rely on `dryRunTurn`?
3. **2.10:** keep `FormulaConstants.json` (formulas as strings, evaluated at runtime, not DM-editable) or replace it
   with plain functions? If DM-editable formulas are wanted, it should move into campaign settings instead.
4. **2.11:** when a move fetch fails, should the app show the error, or keep substituting an 80-power Normal move?
5. **1.6 / 1.7 / 1.8:** keep or drop the `.kilo/`, `.agents/` and `agent/` trees, `chromatic`, and `openapi.yml`.
6. **3.10:** customisable balls are in scope (catching stays the d20 system)?
7. **3.11:** a new `custom_side_conditions` collection (needs a `firestore.rules` change and a deploy by you).

### Answers (Kendon, 2026-10-14; 2 and 3 decided by the lead under his "pick and execute" standing preference)
1. **3.1: YES.** It is a bug fix: homebrew and official abilities share one rule path, and conditional homebrew passives respect their conditions.
2. **4.8: YES.** Shrink TurnPreviewCalculator to ordering and targeting, and take everything else (rolls, damage ranges, immobilisation, berries) from `dryRunTurn`, so the resolver is the single source of truth. Do it after the Wave 4 split of executeMoveAction, and keep every existing preview display (damage ranges, fizzles, "hits this slot in 2 turns", and so on) working, checked by tests.
3. **2.10: replace `FormulaConstants.json` with plain named functions or constants.** It isn't DM-editable today, so evaluating strings at runtime is just overhead. If DM-editable campaign rules (STAB, crit multiplier and the like) are wanted later, that is a separate campaign-settings feature. Note it in the plan's open-ideas list; don't build it now.
4. **2.11: SHOW AN ERROR.** A move that fails to load is shown to the DM as an error, with no silent 80-power Normal substitute.
5. **1.6 / 1.7 / 1.8: REMOVE ALL** of `.kilo/`, `.agents/`, `agent/`, `chromatic` and `openapi.yml`. DOCS/ and the Hermes skill are the agent docs. Keep DOCS/PROJECT_STANDARDS.md and fix any references to the removed paths.
6. **3.10: YES**, custom Poké Balls are in scope (catching stays the d20 system).
7. **3.11: YES**, add a `custom_side_conditions` collection, with a firestore.rules change, a rules test (one legit flow, one abuse), and `npm run test:rules`. Kendon deploys the rules himself.

### Open ideas (not planned)
- DM-editable campaign rules (STAB, the crit multiplier and the like) as a campaign-settings feature. FormulaConstants.json
  was removed in 2.10 because nobody could edit it (Kendon answer 3).
