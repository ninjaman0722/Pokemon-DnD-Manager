# Data sources (audit, Oct 2026)

Kendon's rule (DOCS/SHOWDOWN_REFERENCE.md "Data source rule"): **PokéAPI is the foundation** for all Pokémon, move, ability and item data. Showdown (the generated `src/engine/data/ps*.json`) **fills only what PokéAPI lacks**. In code: `pokeApiValue ?? psValue`. When both have a value and disagree, PokéAPI wins. Showdown stays the reference for how mechanics *behave*.

The engine resolves turns synchronously, so PokéAPI data it needs is loaded before the battle: moves through `fetchMoveData` (useMoveDetails -> `moves_details`), forms through `fetchFormData` (utils/pokeApi/forms.ts, prefetched by DMBattlePage into `form_stats`).

`npm run check:ps-data` cross-checks moves, battle-only forms and the type chart against PokéAPI and lists every disagreement (current list: SHOWDOWN_REFERENCE "PS vs PokéAPI disagreements").

## Snapshots

| File | Built by | Source | Built |
|---|---|---|---|
| `src/engine/data/pokeapiSpecies.json` (every PokéAPI `pokemon` row: slug, id, species dex number, types) | `node scripts/build-pokeapi-species.mjs` | PokéAPI REST `/api/v2/pokemon` decides which rows exist; the GraphQL mirror (`beta.pokeapi.co/graphql/v1beta`) fills the rows it has, REST `/pokemon/{name}` the rest | 2026-10-23: 1351 rows, 326 forms (52 from REST) |

Rebuilt 2026-10-23 because the GraphQL mirror lags REST: it had 1302 rows and none of the Legends Z-A Megas
(Raichu Mega X/Y, Absol Mega Z, Zygarde-Mega... 49 new rows, ids 10278-10326). REST also renamed three default
varieties (`pyroar` -> `pyroar-male`, `frillish` -> `frillish-male`, `jellicent` -> `jellicent-male`; `/pokemon/pyroar`
is a 404 now): fetches go through `pokemonSlug` (officialSpecies.ts) and campaign migration version 5 rewrites stored
ids. The new forms have stats, types and weight in PokéAPI (checked: Raichu Mega X 60/135/95/90/95/110, Absol Mega Z,
Magearna-Mega, Tatsugiri-Curly-Mega). Some list no ability (Zygarde, Magearna, Tatsugiri Megas; Raichu Mega X has
Electric Surge) and Zygarde-Mega has no `front_default` sprite: by the data rule the ability comes from PS where PS
has the form (transformations.ts already does this per field), and a missing sprite shows the fallback.

Checked 2026-10-23 against live PokéAPI REST:
- **No ability in PokéAPI** (`abilities: []`): Zygarde-Mega, Magearna-Mega, Magearna-Original-Mega and the three
  Tatsugiri Megas. PS fills it (`pokeApi || ps` in `applyTransformation`): Aura Break, Soul-Heart, Soul-Heart, Commander.
  `scripts/build-ps-data.mjs` used to keep only formes starting with Mega/Primal, so Tatsugiri's `Curly-Mega` /
  `Droopy-Mega` / `Stretchy-Mega`, Magearna's `Original-Mega` and Meowstic's `M-Mega` / `F-Mega` were missing from
  `psPokedex.json` and got no ability at all; it now keeps `-Mega` formes too (106 -> 112 forms). Meowstic's Megas have
  Trace in PokéAPI, so PokéAPI's wins there. Pinned in `MegaEvolution.test.ts`.
- **Zygarde-Mega sprite:** PokéAPI's `sprites.front_default` is null and `sprites/pokemon/10301.png` is a 404 in the
  PokeAPI/sprites repo. The only Zygarde-Mega images PokéAPI lists are HOME renders, official artwork and Legends Z-A
  model sprites (`versions/generation-ix/legends-za`, .webp), none of them classic pixel art (DOCS/design/SYSTEM.md
  section 7), so none is used: a Mega Zygarde keeps showing the base Zygarde sprite (fetchFormData stores
  `sprite_url: ''`, applyTransformation keeps the current sprite). Re-check when PokeAPI/sprites adds a 10301.png.
- PS marks the Z-A Mega Stones (Zygardite, Magearnite, Tatsugirinite...) `isNonstandard: "Future"`, which
  build-ps-data skips, so these Megas are not in the official transformation table; they work through a species'
  own `transformations` (Pokédex editor).

## Audit

| Field | Where it is read | Source before | PokéAPI has it | Action / source now |
|---|---|---|---|---|
| Species base stats, types, abilities, weight, height, sprites, learnset | utils/pokeApi/pokemon.ts `fetchPokemonData` (creation, AddPokemonModal, evolution, BattleSetup opponents) | PokéAPI | y | none (already PokéAPI) |
| Move type, power, accuracy, damage class, effect text, target | `fetchMoveData` -> `moves_details` | PokéAPI | y | none |
| Move PP (current) | `fetchMoveData` `pp` | PokéAPI | y | none |
| Move max PP (Mimic copy, Leppa / Ether / Elixir / Lunar Dance restores, Bag PP list) | rules/actions/moves.ts `restore_pp` / `copy_last_move`, bagItems.ts `movePPList` | PS `pp` (no max was kept; Mimic read PS **before** `max_pp`) | y | **changed**: `fetchMoveData` keeps PokéAPI's PP as `max_pp`; every reader is `max_pp ?? PS pp`. Take Heart copies at 10 (PokéAPI), not 15 (PS) |
| Move priority | `withShowdownData` (psMoves.ts; turn order, executor, preview); DamageCalculator Tera 60-BP floor | PS laid **over** PokéAPI's | y | **changed**: `move.priority ?? ps.priority`. No official move disagrees today, so nothing visible changes |
| Move crit ratio / always-crit | `withShowdownData`, priorityCrit.ts | PS laid over | partly (`meta.crit_rate`, missing for Gen 9 moves) | kept PS (Kendon's list), but a move's own value now wins (`move.critRatio ?? ps`) |
| Move flags (contact, sound, punch, protect...) | `withShowdownData`, `moveHasFlag` | PS | n | kept PS |
| Drain, recoil, hit count, crash damage | ShowdownMoveRules.ts, battleSetup `getMultiHitRange`, afterMove.ts | PS | partly (`meta.drain`, `min_hits/max_hits`; missing for Gen 9 moves) | kept PS (Kendon's list); check:ps-data shows they agree wherever PokéAPI has a value, except Beat Up (PS sets hits in a handler) |
| Secondaries, self / selfBoost, boosts, status, volatileStatus, heal, ohko, ignoreImmunity, breaksProtect, stallingMove, sleepUsable, thawsTarget, weather / terrain / sideCondition | ShowdownMoveRules.ts and engine readers | PS | partly (`meta.ailment`, `stat_changes`, chances; no handlers) | kept PS (behaviour) |
| Move target for picking targets | battleSetup `getTargetOptions` (move.target) | PokéAPI | y | none |
| Move target for behaviour (hits the user's side, foe side, called move aims at self) | TurnMoveExecutor, immunity.ts, priorityCrit.ts, conditions `check_move_target` | PS target first, PokéAPI mapped as fallback | coarser (`user-and-allies` = PS allyTeam / allies / allySide; `selected-pokemon` = PS normal / any) | kept PS: it is the detail PokéAPI lacks |
| Called move the Pokémon doesn't know (Metronome, Copycat, Assist from a foe) | movePreparation.ts `psMoveDetails` | known / teammate's PokéAPI details, else PS | y, but any of ~900 moves, can't be prefetched | kept: PokéAPI when the Pokémon or a teammate has it loaded, PS otherwise |
| Mega / Primal / Crowned / Ultra Burst / Terapagos form: stats, types, ability, weight, sprite | transformations.ts `applyTransformation` | PS (`psPokedex.json` forms) **first**; prefetched PokéAPI data only for the sprite | y (97 of 106 forms; 112 since the Z-A `-Mega` formes) | **changed**: PokéAPI from `form_stats` (prefetched with `fetchFormData`) per field, PS only when PokéAPI has none: the Ogerpon Tera forms, and the ability of Heatran / Darkrai / Zygarde / Magearna / Magearna-Original / Tatsugiri / Zeraora-Mega (PokéAPI lists none) |
| Moves a form swaps in (Crowned Iron Head -> Behemoth Blade / Bash) | transformations.ts | PS | y | **changed**: prefetched PokéAPI move data in `form_stats[form].moves`, PS fallback (PS name kept for the key style) |
| Rule-driven form changes (Tera Shift, Disguise, Zero to Hero, homebrew) | formChange.ts `applyFormChange` | prefetched form (PokéAPI) else PS form, all-or-nothing | y | per-field `form_stats ?? PS` (same result today) |
| Weight of a species with no prefetched form | formChange.ts `speciesWeight` | PS `weights` | y | kept as last fallback (instances carry PokéAPI weight from creation) |
| Which forms exist / transformation table (Mega Stone -> form, Primal Orbs, Rayquaza's Dragon Ascent, Ultra Burst, Tera) | transformations.ts `OFFICIAL` | PS | n (no item -> form mapping) | kept PS (Kendon's list: megaStone mapping) |
| Item can't be removed (Mega Stones, orbs, masks) | transformations.ts `itemLockedTo` | PS `takeLocked` | n | kept PS |
| Fling power and effect | formula.ts `[user.fling_power]`, actions/items.ts `fling_item` | homebrew item, else PS | y (`fling_power`, `fling_effect`) | kept PS (Kendon's list: Fling) |
| Berry check | psMoves.ts `isBerryItem` | PS `isBerry`, else name ends in 'berry' | y (item category) | kept PS (sync, no item data loaded in battle) |
| Item name, sprite, category, effect text | utils/pokeApi/items.ts | PokéAPI | y | none |
| Breakable abilities (Mold Breaker) | CombatantProperties `isBreakableAbility` | PS `psAbilities.json` | n | kept PS |
| Ability name and text | utils/pokeApi/pokemon.ts `fetchAbilityData` | PokéAPI | y | none |
| Ultra Beast / Paradox tags | pokedex.ts `hasSpeciesTag` | PS tags, instance `tags` first | n (PokéAPI has only is_legendary / is_mythical) | kept PS |
| Not fully evolved (Eviolite) | pokedex.ts `isNfe` | instance `nfe` (homebrew), else PS `nfe` | no field (derivable from evolution-chain) | kept PS; open question for Kendon below |
| Type chart | TypeDictionary.ts (hardcoded) | hardcoded | y (`damage_relations`) | kept (static and needed synchronously); check:ps-data now compares it with PokéAPI: 0 differences |
| Move editor defaults for a homebrew copy of an official move | MoveEditor.tsx (flags, critRatio, willCrit, stallingMove, breaksProtect) | PS | n (flags), partly (crit) | kept PS |

## Open questions for Kendon

- **PokéAPI targets that are wrong for the games** (picking follows PokéAPI by the rule): Take Heart (all-allies: in doubles the user gets +2 / +2 instead of +1) and Matcha Gotcha (selected-pokemon: one foe instead of both). Details in SHOWDOWN_REFERENCE "PS vs PokéAPI disagreements". A per-move target override in data, or PS's target for these, needs his decision.
- **Eviolite / nfe**: PokéAPI has no "not fully evolved" field; it can be derived by walking the species' evolution chain at creation (an extra fetch per new Pokémon, and regional-form edge cases PS's `nfe` already handles). Kept PS until he wants that.

## Exception: encounter locations and habitats come from Bulbapedia (Kendon, 2026-10-28)
PokéAPI's encounter data stops partway through Gen 8: it has none for Scarlet/Violet, and none for gift or legendary Pokémon in any generation. Its `pokemon-habitat` data stops at Gen 3 (species #358). For consistency, ALL encounter location and habitat data comes from Bulbapedia instead, for every generation.
- **Licence:** CC BY-NC-SA 2.5. The app stays free (Kendon: no paid version planned). The derived dataset file is shared under the same licence and credits Bulbapedia, and the app shows a credit line. Ads would break the non-commercial term.
- **How:** a build-time script reads Bulbapedia's MediaWiki API, rate-limited, with a User-Agent and a cache, and writes a data file shipped with the app. The app never calls Bulbapedia at runtime. Rows the script can't parse cleanly are listed for hand-fixing, never guessed.
- **Built (encounters phase 2, 2026-10-29):** `scripts/build-habitats.mjs` writes `src/engine/data/habitats.json` (read through `src/engine/habitats.ts` `habitatsOf(speciesId)`) and `DOCS/encounters/habitat-import-report.md` (the hand-fix list). The JSON's `_meta` carries the licence, the attribution and the build date; keep them when hand-editing.
- **Credit line (required):** every screen that shows habitat or encounter-location data, plus the app's about/credits area, must show: "Habitat and encounter-location data from [Bulbapedia](https://bulbapedia.bulbagarden.net), licensed under [CC BY-NC-SA 2.5](https://creativecommons.org/licenses/by-nc-sa/2.5/)." Read the text from `HABITAT_META.attribution` rather than retyping it. **Built (encounters phase 3):** `components/molecules/BulbapediaCredit` (links taken from `HABITAT_META`) in Settings > Credits, the Encounters page footer, the section editor and the encounter table.
- **Everything else is unchanged:** PokéAPI first, Showdown for gaps.
