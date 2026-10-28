CHECKED: 11 areas, 485 PokéAPI evolution pairs (540 chains), 29 bag items probed. FINDINGS: 40 (6 high / 18 med / 16 low)

# Out-of-battle audit: the tabletop loop between battles (Oct 2026)

Read-only audit of `~/Projects/pokemon-dnd-app` (main @ 5083d6c). The battle engine is audited separately in `BATTLE.md`.
References: PokéAPI (live REST, fetched 2026-10-24), the mainline games' formulas on Bulbapedia (cited per finding), and
the app's own Gen 7+ bag data in `src/engine/data/items.ts` where it already matches the games.
Deliberate differences in `DOCS/SHOWDOWN_REFERENCE.md` (the d20 catch DC, Release deleting the record, Magic-Missile multi-hit,
no Tera/Z/Dynamax) are not reported as gaps.

**How it was checked**
- Code read end to end for each flow (creation → summary/edit → bag → battle launch → battle end → rest).
- Throwaway vitest probes ran the real functions (`applyPokemonItemEffect`, `calculateAllStats`, `calculateCatchMechanics`,
  `turnUpdates` / `launchResetUpdates` / `buildCombatants`, `restUpdates`, and `fetchEvolutionOptions` against live PokéAPI).
  The probe files lived in `$TMPDIR/outside_probe/` and nothing was written to `src`.
- Evolution coverage: all 540 `/evolution-chain` docs were downloaded. A Python replica of the app's condition handling (the
  condition extraction in `evolution.ts:245-270` and the evaluation in `EvolutionWizardModal.tsx:122-149`) was run over every
  detail row. The replica was cross-checked against the real `fetchEvolutionOptions` for 16 species.

Finding format: `- [kind] [sev]`, where sev is high (a trial campaign hits it in session 1), med (within a few sessions) or low (rare).

## Summary

| # | Area | Status | high | med | low |
|---|---|---|---|---|---|
| 1 | Stats (formula, IV/EV, nature, recalculation) | partial | 0 | 1 | 3 |
| 2 | Experience and levelling | **missing** | 2 | 1 | 1 |
| 3 | Move learning (level-up, TM, tutor, PP, bans) | partial | 0 | 4 | 3 |
| 4 | Evolution (all PokéAPI triggers) | partial (385 / 485 pairs faithful) | 0 | 2 | 4 |
| 5 | Catching (d20 system) | partial, **post-catch broken** | 2 | 2 | 1 |
| 6 | Healing and restoring between battles | partial | 1 | 2 | 1 |
| 7 | Friendship, affection, held items after battle | partial | 0 | 2 | 1 |
| 8 | Abilities | partial | 0 | 1 | 0 |
| 9 | Wild encounters and spawns | partial (manual only) | 0 | 2 | 1 |
| 10 | Shops and economy | **missing** | 1 | 1 | 0 |
| 11 | Breeding and eggs | missing (status only) | 0 | 0 | 1 |
| | **Total** | | **6** | **18** | **16** |

Plus two `[cross-ref]` notes for BATTLE.md (PP inside a battle; Return / Frustration), not counted. In the list below, `5.1` means
the first finding in section 5, and so on.

### Top gaps (ranked)

1. **Catching a wild Pokémon deletes it** (5.1, high). "Caught it" moves the session copy to the trainer, then removes it from the session. No instance is created, nothing goes to the party or PC, and no ball or OT is stored.
2. **Every official species has catch rate 150** (5.2, high). PokéAPI's `capture_rate` is never put on the instance, so Mewtwo and Caterpie both get DC 8.
3. **No experience at all** (2.1, high). There is no XP field, no gain formula after battle, and no growth rate. Level is a number the DM types.
4. **Out-of-battle healing parses item names** (6.1, high). Super and Hyper Potion heal 20, Max Ether and PP Max fully heal HP, Super Repel heals 60, and Fresh Water is used up for nothing.
5. **No shop or prize money** (10.1, high). Money is a hand-edited number and item prices are DM-typed (default ₽200).
6. **Rare Candy and EXP Candy are used up with no effect** (2.2, high).
7. **Regional and form evolutions go to the wrong form** (4.2, med, 56 pairs). Alolan Vulpix becomes Kanto Ninetales, Pikachu can't become Alolan Raichu, Kanto Meowth can become Perrserker, and Rockruff is always Midday.
8. **Trade and special-trigger evolutions show "No requirements"** (4.1, med, 53 pairs). This covers Machoke, Kadabra, Haunter, Gimmighoul, Annihilape, Kingambit, Pawmot and others.
9. **Consumed Berries come back** at the next battle launch (7.1, med). Games: Berries are consumed permanently (Gen 9).
10. **PP never persists between battles**, and the rest writes a field nothing reads (3.4, med).
11. **Evolving keeps the ability by array index, not by slot** (8.1, med). An Adaptability Eevee becomes a Hydration (Hidden Ability) Vaporeon.
12. **A TM from the bag teaches any move to any Pokémon** (3.2, med). There is no learnset check.
13. **Any status-cure item cures any status** in the summary's status picker (6.2, med). For example, an Antidote cures sleep.
14. **Campaign bans are not enforced** on learning moves, equipping or using items, or evolving into a banned species (3.7, med).
15. **Poké Balls are never spent** from the bag when thrown (5.3, med).

Not covered in depth: the player-side permission paths (what `firestore.rules` lets a player write when editing their own Pokémon) were not re-audited. The other areas are covered.

---

## 1. Stats

**Status: partial.** One formula (`calcHp` / `calcStat`, `src/utils/pokemonUtils.ts:13-21`) is shared by the sheet, the battle engine (`engine/DamageCalculator.ts:480,494`) and form changes (`engine/formChange.ts:94`). The formula matches the games with IV = 31 and EV = 0. Probe: Garchomp at L50, Jolly, gives 183/150/115/90/105/134, and `'jolly'` and `'Jolly'` give the same result, so the case-insensitive nature fix holds (`pokemonUtils.ts:4-8`). The sheet derives stats live from `base_stats` + `level` + `nature` (`hooks/usePokemonStats.ts:11-13`). `max_hp` is stored, and is rewritten on level change (`EditPokemonModal/index.tsx:208-222,249`) and on evolution (`EvolutionWizardModal.tsx:73-74`).

- [missing] [med] **IVs and EVs don't exist, and the items that train them are used up for nothing.** The schema has no IV or EV fields (`schema/index.ts:22-80`); the comment at `pokemonUtils.ts:11` fixes IV 31 / EV 0. This simplification isn't recorded as deliberate in SHOWDOWN_REFERENCE. Probe: HP Up (and every vitamin) goes through `applyPokemonItemEffect`, which only appends it to `used_items` (`pokemonUtils.ts:181-186`) and still takes one off the bag. PP Up does the same (see 3.5).
  - games: Stat formula, IV 0-31, EV 0-252 per stat / 510 total (Bulbapedia "Stat", "Effort values"; vitamins give +10 EV, PokéAPI hp-up effect "Raises HP effort").
  - fix: either record "fixed IV 31 / EV 0" as a deliberate difference and refuse vitamins ("It won't have any effect") without spending them, or add `ivs` / `evs` to the instance and to `calcStat`.
  - PARTLY f6cb037: vitamins, PP Up and other items with no effect are refused and kept, not spent. IVs/EVs are still not modelled (Kendon to decide).
- [wrong] [low] **Shedinja's HP isn't fixed at 1.** `calcHp(1, L)` gives `floor(33L/100)+L+10` (36 at L20).
  - games: Shedinja's max HP is always 1 (Bulbapedia "Stat" HP formula note). PokéAPI base HP is 1 (`/pokemon/shedinja`).
  - fix: in `calcHp`, return 1 when the base HP is 1.
  - FIXED f343089: calcHp returns 1 for base HP 1 (Bulbapedia "HP"; PS data/pokedex.ts shedinja maxHP: 1).
- [wrong] [low] **On a level change or evolution, current HP scales by the ratio** (`EditPokemonModal/index.tsx:214-219`, `EvolutionWizardModal.tsx:74`). In-battle form changes keep the damage taken instead (`formChange.ts:91-94`), so the two paths disagree.
  - games: on a level-up the current HP rises by the same amount as the max HP, so the damage taken is kept (Bulbapedia "Level"; the exact sentence wasn't re-found in this fetch, so verify before fixing).
  - fix: use `newMax - (oldMax - current)` everywhere, through one helper shared with formChange.
  - FIXED 806a83b: one helper (utils/levelUp.ts hpAfterMaxChange) for levelUpTo, the Evolve wizard and the summary's level input: current HP moves by the max HP change (Bulbapedia "Rare Candy": a fainted Pokémon gets HP "equal to the amount its maximum HP increased"; PS sim/pokemon.ts max HP change).
- [ux] [low] **Mints overwrite `nature`** (`pokemonUtils.ts:137-146`). The games keep the original nature and change only the stat nature. This doesn't matter in battle, but the original nature is lost from the sheet.
  - fix: optional `stat_nature` field, or accept the change and record it as deliberate.
  - FIXED f2d3ba1: mints set `stat_nature`; stats (sheet, detail panel, DamageCalculator, Tyrogue's check) read statNatureOf, the nature stays and is shown with "<X> Mint" (Bulbapedia "Mint"). Toxel still reads the real nature.

## 2. Experience and levelling

**Status: missing.** No file under `src` mentions experience, growth rate or EXP (grep `experience|growth_rate|exp`). The only levelling path is the DM's Level number input (`EditPokemonProfile.tsx:286`; players see it read-only, `:236-239`). There is no battle-end step at all: DMBattlePage has no end-of-battle handler, so nothing happens when a battle finishes.

- [missing] [high] **No XP gain after battle and no growth rates.** PokéAPI provides `pokemon.base_experience` (Bulbasaur 64) and `pokemon-species.growth_rate` (Bulbasaur medium-slow, Mewtwo slow), and the app reads neither (`utils/pokeApi/pokemon.ts:259-355`).
  - games: Gen VII+ scaled formula ΔEXP = (b·L/5 · 1/s · ((2L+10)/(L+Lp+10))^2.5 + 1) · t·e·v·f·p. Here t = 1.5 for a trainer's Pokémon, e = 1.5 for a Lucky Egg, f = 1.2 for high affection, and s splits between participants. Exp. Share gives non-participants half (Gen VI+). Source: Bulbapedia "Experience", formula section (oldid 4647633).
  - fix: add `experience` to the instance. Add a battle-end "award XP" step on the DM page that lists each fainted foe's b / L and asks the DM to confirm participants (no rolls needed). Level thresholds come from PokéAPI `/growth-rate/{id}` `levels[]`. Then hand off to a level-up flow (2.3).
  - FIXED d2dac46: levelling mode 'xp' (campaign setting, 421570f). `experience` + `growth_rate` on the instance, PokéAPI growth curves (engine/data/growthRates.json) and base_experience; End battle opens the editable award summary (XpAwardDialog: foes' level and base exp, Battled ticks, bonus per Pokémon), Gen VII+ scaled formula (utils/experience.ts xpGain); XP bar; the level-up dialog follows. DOCS/homebrew/LEVELLING.md.
- [wrong] [high] **Rare Candy and EXP Candies are used up and do nothing.** Probe: `rare-candy` and `exp-candy-m` (category `vitamins`) return `{used_items: ['rare-candy']}` and take one off the bag (`pokemonUtils.ts:181-198`).
  - games: +1 level, plus friendship (PokéAPI rare-candy "Causes a level-up and raises happiness"). EXP Candy gives a fixed amount of EXP (Bulbapedia "Exp. Candy").
  - fix: give Rare Candy a `level_up` bag rule that goes through the same level-up flow. Refuse items with no handler instead of spending them.
  - FIXED fa60240: Rare Candy runs the shared level-up step utils/levelUp.ts levelUpTo (level, max HP, new level-up moves; Evolve re-checks), which XP and milestone levelling will reuse. EXP Candy is refused and kept until the XP system exists. Friendship gain not added (amounts not verified).
  - Friendship gain added 627c76e (Rare Candy counts as a vitamin, Gen 9 table).
  - FIXED d2dac46: EXP Candy XS/S/M/L/XL give 100/800/3,000/10,000/30,000 Exp. Points (Bulbapedia "Exp. Candy") and level up through the shared step; Rare Candy now opens the level-up dialog too (15d36bb). Players ask the DM (676cb69: levels are DM-only in firestore.rules).
- [missing] [med] **No level-up flow.** A level change doesn't offer the new level-up moves, doesn't check evolution, and doesn't change friendship (EditPokemonModal only rescales HP, `:208-222`). The Evolve button appears only once the conditions are met (`EditPokemonProfile.tsx:171`).
  - games: on each level gained, the game offers that level's moves (with forget-a-move at 4), then checks the level-up evolutions; levelling up also raises friendship (Bulbapedia "Level", "Friendship". The per-band amounts weren't re-fetched; take them from the Friendship page when building this).
  - fix: a `levelUp(p, toLevel)` helper used by XP, Rare Candy and the DM input. It returns the moves learned at levels in (old, new], whether an evolution is now available, and the friendship delta. The summary then walks the DM through them.
  - PARTLY 627c76e: levelUpTo also raises friendship per level (Gen 9 table). The DM's Level input still doesn't offer moves; XP is not built (Kendon).
  - FIXED 15d36bb: one level-up dialog for every level gain (XP, milestone, party level sync, Rare/EXP Candy): new stats, the moves of every level passed (learn / forget one / skip, four at most), then a ready level-up evolution offered through the Evolve wizard (decline allowed). Milestone 'Level up' 9257cc7, party level 2d723e8. The DM's raw Level number input in the edit modal still only rescales HP (use Levels > Level up for the flow).
- [missing] [low] **Exp. Share, Lucky Egg and affection have no effect.** They exist only as items (PokéAPI `exp-share`, `lucky-egg`, category `training`). This depends on 2.1.
  - FIXED d2dac46: Lucky Egg ×1.5, friendship 220+ ×4915/4096 (Gen VIII+), Exp. Share = Gen VI+ whole-party half (campaign setting `exp_share`, default on). Affection (Gen VI-VII) is not modelled.

## 3. Move learning

**Status: partial.** Four slots (`schema/index.ts` `moveset` max 4). The picker has Level up / TMs / Egg + tutor / Remember tabs (`PokemonMovesTab.tsx:122-133`) with clear and reorder controls (`:98-106`). The learnset comes from PokéAPI's first version group in `VERSION_PRIORITY` (`utils/pokeApi/pokemon.ts:362-415`).

- [wrong] [med] **Level-up moves above the Pokémon's level can be picked, by the DM and by players.** They are only greyed (`PokemonMovesTab.tsx:145`, `muted`, still clickable), and the "Remember" tab offers any move ever learned (`:178`).
  - games: a level-up move is learnable at its level; the Move Reminder offers level-up moves at or below the current level (Bulbapedia "Move Reminder").
  - fix: disable rows with `m.level > level` for players. Keep a DM override, as the TM tab already does (`:159`).
  - FIXED 7bb7695: players can no longer pick level-up moves above the level (DM still can). The Remember tab is unchanged.
- [wrong] [med] **A TM used from the bag teaches any move to any Pokémon.** Probe: `tm-surf` on Pikachu → `learned_moves: ['surf']` (`pokemonUtils.ts:118-135`). The summary's TM tab does filter by learnset (`PokemonMovesTab.tsx:78`), so the two paths disagree. When the four slots are full, the move only lands in `learned_moves` with an "equip it" message.
  - games: the TM fails with "can't learn" when the move isn't in the Pokémon's machine learnset (PokéAPI `pokemon.moves[].version_group_details.move_learn_method = machine`).
  - fix: check `fetchPokemonLearnset(...).machine` in the bag path and don't spend the TM when it fails.
  - FIXED 7bb7695: the bag TM checks the machine learnset (utils/itemUse.ts) and is kept on "can't learn".
- [wrong] [low] **The TM list is hardcoded and doesn't match PokéAPI item ids.** `constants/tms.ts:1` is a hand list of moves turned into synthetic `tm-<move>` items (`hooks/useInventory.ts:55,120-131`). PokéAPI's real ids (`tm01`, category `all-machines`) are filtered out of the item list (`utils/pokeApi/items.ts:12`).
  - fix (data rule): build the TM list from PokéAPI `/machine` for one version group, or record the synthetic list as deliberate.
  - LEFT (Oct 27): not simple. The bag stores synthetic `tm-<move>` ids; moving to PokéAPI `tmNN` items needs a per-game `/machine` map (TM numbers differ per game), a bag migration and the TM tab rewritten. Needs Kendon's call on which game's TM numbering to use.
- [wrong] [med] **PP doesn't persist between battles, and the rest restores a field nothing reads.** Probe: a Pokémon saved with `moves_details.tackle.pp = 30` comes back at 35 in the next `buildCombatants`. `moves_details` is rebuilt from the page's freshly loaded move cache unless Transform or Mimic replaced it (`engine/battleSetup.ts:126-130`). `restUpdates` writes `current_pp` (`utils/rest.ts:13`), but the engine reads `pp` (`engine/turn/movePreparation.ts:37`). `PokemonDetailPanel.tsx:125` displays that never-written `current_pp`.
  - games: PP persists until restored (Pokémon Center, Ether, Leppa).
  - fix: in `buildCombatants`, lay the stored `moves_details[m].pp` over the loaded data. Make `restUpdates` write `pp = max_pp`.
  - [cross-ref] Inside one battle, `resolveTurn` gets the live combatants (`hooks/useTurnExecution.ts:55`), whose `moves_details` entries are the shared objects of `useMoveDetails`. If the executor's in-place `slot.pp = …` reaches those objects, two Pokémon that know the same move would share PP until reload. Not probed; for BATTLE.md to confirm.
  - FIXED 6f69d8d: buildCombatants lays saved PP over the loaded data on a per-Pokémon copy (also removes the shared-object cross-ref); rest writes pp = max_pp; the detail panel reads pp.
- [missing] [low] **No PP Up / PP Max.** There's no per-move PP-up count; `max_pp` is PokéAPI's base PP (`utils/pokeApi/moves.ts:54-55`). Probe: PP Up is used up for nothing, and PP Max *fully heals HP*, because the name contains "max" (`pokemonUtils.ts:99-101`; see 6.1).
  - games: each PP Up adds 20% of base PP, up to 3 (+60%) (PokéAPI pp-up / pp-max effect text).
  - fix: a `pp_ups` count per move slot; `max_pp = base + floor(base/5) * ups`.
  - FIXED d9addff: `pp_ups` per move (0-3), max PP = base + floor(base/5) per PP Up (Bulbapedia "PP Up"), not on Sketch / Revival Blessing; buildCombatants raises the loaded max; the bag asks for the move (Ether too).
- [missing] [low] **Learnset selection skips newer version groups and keeps one entry per move.** `VERSION_PRIORITY` lacks legends-arceus, brilliant-diamond-shining-pearl, the-teal-mask, the-indigo-disk and legends-za (`pokemon.ts:362-368`). `find` keeps only the first detail of a move in that version, so a move learnt both "on evolution" (level 0) and at level N shows once (`:402`).
  - fix: add the missing groups; collect every level-up detail.
  - FIXED 07000be: every level-up detail in the chosen game is kept; `black-2-white-2` (was misspelt) and BDSP added. Legends: Arceus / Z-A and Let's Go left out on purpose (different move systems).
- [wrong] [med] **Campaign bans aren't applied to learning moves, equipping or using items, or evolving.** `banOf` / `blacklist` is read only by AddPokemonModal (`AddPokemonModal.tsx:303-304`), Compendium and the compare tab. `PokemonMovesTab`, the bag and `EvolutionWizardModal` never check it.
  - TARGET.md Decisions: "Bans stop picking and learning only."
  - fix: filter learnable moves (and disable held/bag picks) with `banOf(campaign.blacklist, kind, id)?.teamBlocked`. Decide whether evolving into a team-banned species counts as "picking".
  - FIXED 7bb7695: team bans block learning banned moves (move picker), using or giving banned items, equipping them in the summary, and evolving into a banned species.

Tutor and egg moves: listed together in one DM-only tab (`PokemonMovesTab.tsx:169-174`); players can't pick them (`disabled`). Acceptable.

## 4. Evolution

**Status: partial.** The flow is: Evolve button (`EditPokemonProfile.tsx:171`) → `EvolutionWizardModal` lists the options whose condition sets pass (`:122-149`) → `fetchPokemonData(newSpecies)` and save (`:48-77`). The conditions come from PokéAPI `evolution_details` (`utils/pokeApi/evolution.ts:245-270`).

**What the app evaluates** (`EvolutionWizardModal.tsx:122-137`): min_level, item (in `used_items`), held_item, min_happiness, known_move (current or ever learned), gender, time_of_day (Trainer Manager's Day / Night / Dusk select, `constants/trainer.ts:1-5`) and needs_overworld_rain (the Weather select).
**What it drops:** any set containing `location` or `min_affection` is removed entirely (`:142`). The `trigger` is filtered out of both the check and the display (`:144`).
**What it ignores (always passes):** party_species, party_type, relative_physical_stats, known_move_type, turn_upside_down, trade_species, min_beauty. These are extracted but never checked. The newer PokéAPI fields are never extracted at all: used_move, min_move_count, min_steps, min_damage_taken, needs_multiplayer, allowed_natures, condition_expression, region, required_pokemon_form, evolved_pokemon_form, version_group.

**Coverage over all official chains** (live PokéAPI, 540 chains, 485 species pairs, 677 detail rows across version groups):

| Result | Pairs | Meaning |
|---|---|---|
| Faithful | 385 | Every condition on every usable row is checked, and the target form is right. |
| Gated but wrong form | 45 | Conditions are checked, but the source form is ignored or the evolution lands on the default variety. |
| Loose | 42 | Offered with an unchecked condition, usually shown as "No requirements". |
| Loose and wrong form | 11 | Both of the above. |
| Unreachable | 2 | Never offered: Yamask → Runerigus (only a `location` row), and Ursaring → Ursaluna (`full-moon` isn't a time option). |

By chain: 254 of the 341 chains that evolve are entirely faithful; 85 have a loose or wrong-form pair, and 2 have an unreachable pair (199 chains don't evolve).

**Every PokéAPI trigger and condition against the app** (counts are species pairs):

| PokéAPI trigger / condition | Pairs | App behaviour | Verdict |
|---|---|---|---|
| level-up + min_level | 421 rows | checked | ok |
| use-item (item) | 76 rows | must already have been used from the bag (`used_items`) | ok (see 4.5) |
| trade (incl. held_item / trade_species) | 26 | trigger dropped → "No requirements", or "Holding X" only | loose (4.1) |
| min_happiness | 20 rows | checked against a field nothing changes (7.2) | ok, but stuck at 70 |
| time_of_day day / night / dusk | 85 rows | checked against the Trainer Manager select; players' sheet always "day" (`TrainerBattlePage.tsx:216-220`) | ok on the DM side |
| time_of_day full-moon | 1 (Ursaluna) | no such option | unreachable |
| known_move | 16 rows | checked (moveset or ever learned) | ok-ish |
| known_move_type (Sylveon) | 1 | ignored | loose |
| location / near_special_rock | 26 rows | whole set dropped; Leafeon / Glaceon still reachable via their stone row | ok except Runerigus |
| gender | 14 rows | checked | ok |
| party_species (Mantyke) / party_type (Pancham) | 2 | ignored | loose |
| relative_physical_stats (Tyrogue) | 3 | ignored → all three offered at L20 | loose |
| needs_overworld_rain (Sliggoo) | 2 rows | checked against the Weather select | ok |
| turn_upside_down (Inkay) | 1 | ignored ("Turn the device upside down" text exists, `:115`) | loose (fine as DM call) |
| min_beauty (Feebas, old games) | 1 | ignored; current row is trade + Prism Scale | loose |
| shed (Nincada → Shedinja) | 1 | offered as a replacement evolution; no second Pokémon | wrong (4.4) |
| use-move / strong- / agile-style + used_move + min_move_count (Annihilape, Overqwil, Wyrdeer) | 3 | ignored | loose |
| three-defeated-bisharp (Kingambit) | 1 | ignored | loose |
| gimmighoul-coins (Gholdengo) | 1 | ignored | loose |
| min_steps (Pawmot, Brambleghast, Rabsca) | 3 | ignored → available at any time | loose |
| needs_multiplayer (Palafin) | 1 | ignored | loose |
| three-critical-hits (Sirfetch'd), recoil-damage + min_damage_taken (Basculegion), take-damage (Runerigus), tower-of-*, meltan-candies, spin (Alcremie), in-battle-level-up (Maushold) | 8 | ignored or dropped | loose / unreachable |
| condition_expression (Wurmple 50%, Dudunsparce 1% three-segment, Maushold 1% three, Alcremie spin) | 5 | ignored | wrong form (4.3) |
| allowed_natures (Toxtricity Amped / Low Key) | 1 | ignored | wrong form (4.3) |
| region / required_pokemon_form / evolved_pokemon_form | 57 pairs | ignored | wrong form (4.2) |

Findings:
- [wrong] [med] **Trade and special triggers show "No requirements" and are always offered** (53 pairs). Probe (`fetchEvolutionOptions`): Machoke → `trigger=trade` only, Gimmighoul → `trigger=gimmighoul coins`, Primeape → `trigger=use move`, Bisharp → `trigger=three defeated bisharp`, Kubfu → `tower of darkness / waters`. The wizard filters the trigger out (`EvolutionWizardModal.tsx:144`), so the remaining set is empty and "met".
  - games: PokéAPI `evolution_details[].trigger` (trade, gimmighoul-coins: 999 coins, use-move: Rage Fist ×20, three-defeated-bisharp…).
  - fix: show every unmodelled trigger or condition as a requirement the DM ticks ("Traded?", "Used Rage Fist 20 times?"). Keep the DM in charge but don't hide it. Extract used_move / min_move_count / min_steps / min_damage_taken / needs_multiplayer so the text is right.
  - FIXED 2e459b4: every PokéAPI condition is extracted (utils/evolutionRules.ts); unmodelled triggers/conditions are listed for the DM to tick (players see "ask your DM"), never "No requirements".
- [wrong] [med] **Regional and form-specific evolutions ignore the form** (56 pairs, plus Ursaluna's time). `fetchEvolutionOptions` looks up by species (`pokeApiSpeciesKey`) and always returns the species' default variety (`evolution.ts:278`). It never reads `required_pokemon_form` / `evolved_pokemon_form` / `region`. Probe:
  - `meowth-galar` is offered Persian at L28 and Perrserker, and Kanto Meowth is offered Perrserker.
  - Pikachu only reaches `raichu`.
  - Kubfu reaches only `urshifu-single-strike` on both paths.
  - Rockruff reaches only `lycanroc-midday`.
  - Alolan Vulpix + Ice Stone → `ninetales` (Kanto), and a Kanto Vulpix with an Ice Stone in `used_items` reaches it too.
  - Others affected: Paldean Wooper → Clodsire (Johto Wooper also offered), Hisuian Growlithe, Voltorb, Zorua, Sneasel, Qwilfish, Galarian Ponyta, Slowpoke, Farfetch'd, Linoone, Corsola, Mr. Mime, Yamask, and the cosmetic forms Burmy, Shellos, Deerling, Flabébé, Pumpkaboo, Sinistea, Poltchageist, Scatterbug / Spewpa, Espurr (female → `meowstic-male`), Lechonk, Basculin.
  - source: PokéAPI `evolution_details[].required_pokemon_form`, `.evolved_pokemon_form`, `.region` (live, e.g. `/evolution-chain/10` Pikachu → raichu-alola with region alola).
  - fix: keep only rows whose `required_pokemon_form` matches the instance's `species_id` (or that have none). Evolve into `evolved_pokemon_form` when it's set. For `region`, add a campaign region setting or let the DM pick the variant.
  - FIXED 2e459b4: rows apply only to their required form (none = the default form) and evolve into evolved_pokemon_form; region is a DM-confirmed requirement; is_default rows replace old-game rows. Coverage over 485 pairs: 480 faithful (was 385); left: Shedinja (4.4), Scatterbug/Spewpa/Milcery cosmetic patterns that are not species rows, Phione (no rows).
- [wrong] [low] **Random and nature splits don't happen.** Toxel is always Amped (`allowed_natures` ignored). Dudunsparce is always two-segment and Maushold always four (the 1% three-segment / family-of-three is unreachable). Wurmple offers both Silcoon and Cascoon at L7 (a 50% split in the games). Milcery (63 rows) collapses to one `alcremie` option.
  - source: PokéAPI `condition_expression.percentage_chance` (99 / 1, 50 / 50) and `allowed_natures`.
  - fix: Toxtricity from the nature list. For the chance splits, a `rollFor` with the exact % at evolution time (the app never rolls). Alcremie: let the DM pick the sweet and cream (held_item + time are in the rows).
  - PARTLY 2e459b4: Toxel by nature and Tyrogue by Attack vs Defense are checked; chance splits (Wurmple, Dudunsparce, Maushold) show the exact % for the table to roll and the DM ticks the result. Alcremie still lands on the default form.
- [wrong] [low] **Nincada → Shedinja replaces Nincada.** It should add a Shedinja: in the games, Nincada becomes Ninjask, and a Shedinja "appears unsought in a Poké Ball after a Nincada evolves" (Bulbapedia "Shedinja", Sapphire Pokédex entry; PokéAPI trigger `shed`). The free-slot and spare-Poké-Ball requirement wasn't re-verified.
  - fix: when Nincada evolves into Ninjask, offer "also create a Shedinja" (it uses up one Poké Ball).
  - FIXED f343089: the shed option is never offered; the DM's Nincada → Ninjask also creates a Shedinja in the party (free party slot + a regular Poké Ball in the bag, which is spent; same level, nature, shininess, OT, pre-evolution moves). Source: Bulbapedia "Shedinja (Pokémon)". Players' evolves can't create it (only the DM creates pokemon_instances), and the wizard says so.
- [wrong] [low] **Item evolutions spend the item whether or not it can evolve anything.** A bag item with category `evolution` is always taken off the bag and appended to `used_items` (`pokemonUtils.ts:181-186`; probe: a Moon Stone on Pikachu is used up). `used_items` is never cleared after evolving.
  - games: a stone that can't evolve the target "won't have any effect" and isn't used up; using a stone evolves at once.
  - fix: use the stone from the Evolve wizard (pick the stone row, take it from the bag on confirm) instead of through `used_items`.
  - FIXED 9acfd59: a stone with no evolution row for the Pokémon has no effect and is kept; one that can points to Evolve, where a stone in the bag meets the requirement and is spent only on Evolve; a needed held item is used up on evolving (Bulbapedia "Methods of Evolution").
- [missing] [low] **No move offered on evolution.** Moves at PokéAPI level 0 / "evolution" aren't offered when evolving (`EvolutionWizardModal.tsx:55-75` keeps the moveset), and the wizard shows no level-up moves for the new species.
  - fix: after evolving, open the move picker on the new species' level-0 and current-level moves.
  - FIXED ee67e22: the wizard lists and offers Evolution moves (PokéAPI level 0) and the current level's moves through offerMoves (Bulbapedia "Evolution").

## 5. Catching (the deliberate d20 DC system)

**Status: partial; the post-catch step is broken.** DC = `max(2, 21 - round(20·(a/255)^0.25))`, where a = rate × HP factor × ball × status × shiny (`utils/catchFormula.ts:2-5,66-70`). Ball data is rule-driven, homebrew balls included (`engine/catching.ts:47-81`), and the DM ticks situation checkboxes (`CatchAssistantModal.tsx:192-202`). The status multipliers 2.5 (sleep, freeze) and 1.5 (paralysis, poison, burn) match Gen V+ (`CatchAssistantModal.tsx:51-58`; Bulbapedia "Catch rate" Gen V+ status bonus). The catch button appears only on wild opponents in WILD battles (`DMBattlePage.tsx:637`).

- [wrong] [high] **"Caught it" loses the Pokémon.** `handleCaptureSuccess` (`DMBattlePage.tsx:385-408`) runs `updateCombatant` (which, for a custom opponent, rewrites the session's `customOpponents`, `:323-331`) and then immediately writes `customOpponents` without it (`:398-405`). Wild Pokémon only ever exist as session `customOpponents` (`Step3OpponentTeam.tsx:42-43`). No `createPokemon` is called anywhere on the battle page (`:5` imports only `updateSession` / `updatePokemon`). As a result, nothing is saved:
  - no `pokemon_instances` document;
  - no party or PC slot (and no "party full → box" path; AddPokemonModal also just refuses at 6, `AddPokemonModal.tsx:140-143`);
  - no `pokeball` stored, no `original_trainer` = catcher, no nickname prompt;
  - HP is set to full (`:394`), where the games keep the caught Pokémon's HP and status (except the Heal Ball).
  - fix: create the instance from the session copy (`owner_id`, `campaign_id`, `pokeball` = the thrown ball, `original_trainer` = catcher name, `friendship` = species `base_happiness`, or the Friend Ball's value, battle_state cleared). Put it in the first empty party slot, else the first free PC box slot. Prompt for a nickname.
  - FIXED cc856a6: Caught it creates a catcher-owned pokemon_instances record (party, else PC, else a new box) with ball, OT, nickname prompt, HP and major status kept (Heal Ball heals, Friend Ball friendship 150). Live-checked in a throwaway campaign.
- [wrong] [high] **Official species have no catch rate; every one uses 150.** `fetchPokemonData` sets `catch_rate` only for homebrew (`utils/pokeApi/pokemon.ts:242`), so `CatchAssistantModal.tsx:70` falls back to `(30 - catch_dc_base 15) × 10 = 150`. Probe (`calculateCatchMechanics`, Poké Ball, full HP): fallback 150 → **DC 8** for every official species. With the real rate it would be Mewtwo (3) DC 16, Caterpie (255) DC 6.
  - source: PokéAPI `pokemon-species.capture_rate` (Mewtwo 3, Pikachu 190); the app already fetches it for the Compendium (`evolution.ts:98`).
  - fix: store `catch_rate` from `pokemon-species.capture_rate` in `fetchPokemonData` (the same call already loads the species for gender, `:263`).
  - FIXED a850c7b: catch_rate stored from capture_rate; older records get it on read in the catch assistant (no stored record had a wrong value, so no migration).
- [wrong] [med] **Thrown balls are never spent.** The modal reads `catchBalls()` (all ball types), not the capturer's bag, and neither "Caught it" nor a miss takes a ball (`CatchAssistantModal.tsx:174-190,206`).
  - fix: list only the balls in the capturer's inventory; take one per throw (miss included).
  - FIXED 41ba55b: only balls in the capturer's bag are listed; Caught it and "It broke free" each take one. Live-checked.
- [wrong] [med] **The Compendium shows a different catch DC from the battle.** The Compendium uses `30 - floor(rate/10)` (`CompendiumDetailDrawer.tsx:289`; Mewtwo DC 30, Caterpie DC 5), while battle uses `catchDC(rate/3)` (Mewtwo DC 16). Homebrew pages use the battle formula (`PokemonEditor.tsx:215`).
  - fix: show `calculateCatchMechanics(...).baseDC` everywhere.
  - FIXED c916860: Compendium uses catchFormula baseCatchDC.
- [wrong] [low] **The status multiplier reads `status_conditions[0]` only** (`CatchAssistantModal.tsx:53`), so a confused-then-burned Pokémon gets ×1. A shiny gets ×3 (`catchFormula.ts:67`), which the games don't do; it isn't listed as a deliberate difference.
  - fix: find the first `isMajorStatus` entry (`rules/ruleHelpers.ts`). Either record the shiny bonus in SHOWDOWN_REFERENCE "Deliberate differences" or drop it.
  - PARTLY c916860: the status bonus reads the major status anywhere in the list. The shiny x3 is left for Kendon (keep and record as deliberate, or drop).

## 6. Healing and restoring between battles

**Status: partial.**
- **Statuses:** majors persist after battle, and volatiles and counters are cleared at the next launch (`battleSetup.ts:186-195`). This matches the games.
- **Pokémon Center:** the DM Tools offer Pokémon Center / Long Rest / Short Rest (`TrainerManager.tsx:100-125`, `utils/rest.ts:9-17`).
- **Fainted Pokémon:** they stay at 0 HP; Revive works from the bag.
- **In battle:** bag healing uses Gen 7+ data rules (`engine/data/items.ts:845-873`).
- **Out of battle:** a separate name-parsing path is used (`pokemonUtils.ts:64-205`, and a second copy in `EditPokemonProfile.tsx:117-155`).

- [wrong] [high] **Out-of-battle items heal the wrong amounts, or heal when they shouldn't.** The probe ran `applyPokemonItemEffect` on each PokéAPI item, on a Pokémon at 10/200 HP. PokéAPI's text says "Restores 20 HP", which the app's `heals? N hp` regex never matches, so the name branch decides (`:74-101`):
  - **Wrong amounts:** Super Potion and Hyper Potion heal **20**, because `includes('potion')` is tested before `'super'` / `'hyper'`. Fresh Water is used up and heals 0.
  - **Heals that shouldn't happen:** Max Ether and PP Max heal to full HP (the name contains "max"). Super Repel heals 60.
  - **Wrongly refused:** Ether and Elixir report "No effect", because there's no PP restore out of battle. Oran and Sitrus Berry can't be used from the bag.
  - games: Gen 7+ values Potion 20, Super Potion 60, Hyper Potion 120 (the app's own `engine/data/items.ts:845-847`). PokéAPI's short_effect for Super / Hyper Potion still carries the old 50 / 200, so the text can't be parsed anyway.
  - fix: run the same `on_bag_use` rules out of battle (`engine/bagItems.ts runBagItem` on a party copy), delete both name parsers, and refuse items with no rules.
  - FIXED f6cb037: out-of-battle items run the same on_bag_use rules (engine/bagItems.ts applyBagItemOutOfBattle); both name parsers deleted. Oran/Sitrus from the bag are still not bag items.
- [wrong] [med] **The summary's status picker cures any status with any cure item.** Every `status-cures` item, and any item whose name contains "heal" (Heal Ball included), is offered as `item:<id>:None`, which sets the status to None (`EditPokemonProfile.tsx:89-93`, `EditPokemonModal/index.tsx:146`). Antidote cures sleep this way. The bag path checks correctly (`pokemonUtils.ts:107-112`; probe: Antidote on a sleeping Pokémon → No Effect).
  - fix: offer only the items whose rules cure the current status (same rules as above).
  - FIXED f6cb037: the status picker offers only items whose rules cure the current status.
- [wrong] [med] **Revive isn't offered in the summary's healing list.** The filter expects category `revives`, but PokéAPI's is `revival` (`EditPokemonModal/index.tsx:147`; PokéAPI `/item/revive` category `revival`), so a fainted Pokémon can't be revived from its summary. The bag path works by name (probe: Revive on 0 HP → 100/200).
  - fix: falls out of the shared bag path above.
  - FIXED f6cb037: healing/revive lists come from the item rules, so Revive is offered on a fainted Pokémon.
- [ux] [low] **Pokémon Center / rest heals every Pokémon in the campaign**, every trainer and NPC included (`TrainerManager.tsx:100-104` loops `pokemonInstances`). Long Rest and Pokémon Center are the same `'full'` rest. "Long Rest / Short Rest" are D&D terms; the homebrew naming decision covers only homebrew tabs, so this is for Kendon to decide.
  - fix: scope to the selected trainer (or the party), and drop the duplicate.
  - LEFT (Oct 27): the buttons say "(All Pokémon)" and "all Pokémon in the campaign", so this is a scope choice, not a slip: selected trainer only, every player trainer, or all. Kendon to pick (with the Long/Short Rest naming).
  - FIXED 43af55f: one Rest action (TARGET Decision 16) in Trainer Manager: scope = the whole party (every player trainer, never NPCs) or chosen trainers; type = Quick rest (HP; fainted stay fainted), Rest (HP + status; fainted revived) or Full rest (HP, status, PP); confirm summary ('Full rest for 4 trainers: 18 Pokémon'). The D&D Long/Short Rest buttons are gone. NPC teams heal at End battle unless their trainer keeps damage (TARGET 15, c2f2da3).

## 7. Friendship, affection and held items after battle

**Status: partial.** Friendship is an editable number (`EditPokemonProfile.tsx:290`), 70 at creation (`pokemon.ts:233,340`). The engine never reads it: there's no `friendship` / `happiness` in `src/engine`. Affection doesn't exist. Held items persist on the instance; give and swap work through `calculateGiveItemUpdates` (`pokemonUtils.ts:207-249`).

- [wrong] [med] **Items consumed in battle come back.** A consumed `held_item_id: null` isn't one of the instance keys `turnUpdates` saves, so it goes into `battle_state` (`battleSetup.ts:56-75`), and the next launch clears `battle_state` (`:214`). Probe: Sitrus Berry eaten → `battle_state.held_item_id = null` → after the next launch reset the instance still holds `sitrus-berry`.
  - games: "Prior to Generation IX, single-use held items used outside of battle facilities and link battles were consumed permanently. In Generation IX, this only applies to Berries" (Bulbapedia "Held item", Mechanics). So restoring Gems, Sash, Air Balloon and similar matches Gen 9, but **Berries must stay eaten**. Items taken by Knock Off are restored after battle (Gen V+).
  - fix: at battle end (or in `turnUpdates`), write `held_item_id: null` to the instance when `isBerryItem(old)` was consumed (not knocked off or stolen).
  - FIXED 6f69d8d: turnUpdates writes held_item_id null when the holder ate its own Berry; knocked-off Berries and non-Berries come back.
- [missing] [med] **Friendship never changes and ignores the species base.** There's no gain on level-up, vitamins or walking, and no loss on fainting. Creation always uses 70, while PokéAPI `pokemon-species.base_happiness` varies (Mewtwo 0; Gen 8+ default 50). Friendship evolutions (Pichu 220; Eevee, Golbat, Chansey and others 160) depend entirely on the DM typing a number.
  - games: Bulbapedia "Friendship" (levelling up, vitamins and walking raise it; fainting lowers it; the Friend Ball and Soothe Bell modify it). Take the exact amounts from that page's per-generation tables when building this.
  - fix: `friendship` = `base_happiness` at creation. Apply the friendship delta in the level-up helper (2.3) and in bag items (vitamins / Rare Candy +, bitter herbs −). Show "friendship ≥ N" progress in the Evolve wizard.
  - FIXED 627c76e: utils/friendship.ts, Gen 9 table (Bulbapedia "Friendship" §Generation IX): level up, Rare Candy / vitamins (incl. PP Up/Max), feathers, friendship Berries, herbal medicines, fainting (-1). Creation uses PokéAPI base_happiness. Not modelled: fainting to a foe 30+ levels higher, walking, Soothe Bell / Luxury Ball, battle items.
- [missing] [low] **Affection is absent** (Gen 6-7 only; Gen 8+ removed it), so the `min_affection` rows are dropped. The current Sylveon row uses friendship. Acceptable; no fix needed beyond 4.1's display.
  - [cross-ref] BATTLE.md: Return / Frustration (PS basePowerCallback reads happiness) have nothing to read in `src/engine`.

## 8. Abilities

**Status: partial.** Creation picks one of the non-hidden abilities at random, or the DM picks any (hidden marked) (`AddPokemonModal.tsx:189-195,454-460`). Ability Capsule and Ability Patch work (`pokemonUtils.ts:149-179`; probe: Patch on Pikachu → `lightning-rod`; Capsule on a one-ability species → No Effect, correct).

- [wrong] [med] **Evolution keeps the ability by array index, not by PokéAPI slot.** `sameAbilitySlot` uses `available_abilities.findIndex` (`EvolutionWizardModal.tsx:26-29`). PokéAPI lists only the slots a species has: Eevee is [run-away (1), adaptability (2), anticipation (3, hidden)] and Vaporeon is [water-absorb (1), hydration (3, hidden)]. An Adaptability Eevee (index 1) therefore becomes a **Hydration** Vaporeon, its Hidden Ability.
  - games: the ability slot follows the personality value; slot 2 goes to slot 1 when the evolution has one regular ability, and only a hidden ability stays hidden (Bulbapedia "Ability" §Mechanics: Eevee's first / second non-Hidden slot).
  - fix: store `slot` with each `available_abilities` entry (PokéAPI `abilities[].slot`) and map by slot, falling back to slot 1.
  - FIXED 2e459b4: abilities carry PokéAPI slot; evolution maps by slot (slot 2 -> 1 when missing); old records derive the slot from is_hidden and order.

## 9. Wild encounters and spawns

**Status: partial (manual only).** A WILD / BOSS battle's foes are hand-built with AddPokemonModal (`Step3OpponentTeam.tsx:42-43,86`): species, level, nature, ability, shiny (Random 1% or Yes / No), gender (from `gender_rate`) and moves. Wild bans are enforced in that picker (`AddPokemonModal.tsx:303-304,323-324`).

- [missing] [med] **There's no encounter generator, and the campaign's spawn data isn't used.** `spawnRarities` and `biomeOverrides` (`schema/index.ts:150-151`) are written from the Compendium (`Compendium.tsx:240-246,281-286`) and only displayed (`CompendiumDetailDrawer.tsx:346`). Nothing rolls an encounter from them, and there are no level ranges. PokéAPI's own encounter data (`/pokemon/{id}/encounters`: location area, min / max level, chance) is unused. `habitat` comes from the deprecated Gen-3 species field (`evolution.ts:100`).
  - fix: a "Generate encounter" step in BattleSetup. The DM picks a biome and a level range; the app lists the non-wild-banned species weighted by rarity and asks the table to roll (`rollFor` choices with exact %).
  - LEFT (Oct 27): needs design (biomes, level ranges, the roll prompt) and Kendon's input.
- [wrong] [med] **A wild Pokémon's random moveset isn't its game moveset.** It is a shuffle of every level-up move at or below its level, across *all* version groups (`pokemon.ts:278-284`, `AddPokemonModal.tsx:214-228`).
  - games: a wild Pokémon knows the last four level-up moves it could have learned by its level (Bulbapedia "Wild Pokémon" / move learning).
  - fix: use the same single version group as `fetchPokemonLearnset` and take the last four distinct moves by level.
  - FIXED 04980ea: the last four distinct level-up moves at or below its level in one game's learnset (Bulbapedia "Wild Pokémon").
- [wrong] [low] **Random shiny is 1%, not 1/4096** (`AddPokemonModal.tsx:199`, `pokemon.ts:230,337`). Creation randomness is allowed and the DM has Yes / No; record the house rate or use 1/4096 (Gen VI+, Bulbapedia "Shiny Pokémon").
  - LEFT (Oct 27): a house-rate choice for Kendon (keep 1% and record it, or use 1/4096).
  - FIXED 62bb097: no app-side shiny rate (TARGET Decision 17): AddPokemonModal's 'Random (1%)' is gone, a 'Shiny' tick (default off) decides, and fetchPokemonData creates is_shiny false. No Math.random for shininess in src.

## 10. Shops and economy

**Status: missing.**
- [missing] [high] **No shop, no buying or selling, no prize money.** `money` is a hand-edited number (`schema/index.ts:128`, `TrainerProfileHeader.tsx:84-85`). Items enter a bag only through the DM's add-item flow.
  - games: prize money after trainer battles (Bulbapedia "Prize money": a per-class base payout × level). Marts sell at the item price; PokéAPI `prices[].sell_price` is half the purchase price where both exist (tm01: 3000 / 1500).
  - fix: a Mart panel on the trainer bag that lists `itemEconomics` items marked `purchasable` at their price and moves money and items. Add a battle-end prize-money prompt (DM confirms).
- [wrong] [med] **Item prices don't come from PokéAPI.** `fetchItemData` returns no price (`utils/pokeApi/items.ts:49-55`). PokéAPI has replaced `cost` with a per-version `prices[]` list (e.g. tm01 sword-shield 40000), but it's empty for many items (`potion`, `revive`, `rare-candy` all `[]`, checked live). The Compendium falls back to a DM-typed `itemEconomics.cost`, with a default of ₽200 in the editor (`CompendiumDetailDrawer.tsx:434`).
  - fix: by the data rule, use PokéAPI's latest `prices[].purchase_price` where present, then the DM's override. Show "no price" rather than 200.

## 11. Breeding and eggs

**Status: missing, and referenced nowhere.** Grep for breed / daycare / hatch / egg_group finds nothing in `src`. The only egg-related feature is the "Egg / tutor" move tab (DM-only, `PokemonMovesTab.tsx:169-174`).
- [missing] [low] No breeding, eggs, egg groups or hatching. Reported for status only (not designed here).

---

## Probe record (for re-checking)

These are the real functions run through vitest in `$TMPDIR/outside_probe/` (now deleted from the repo's view; it never lived in `src`):
- `calculateAllStats(garchomp, 50, 'jolly' | 'Jolly')` → identical; `'adamant-mint'` as a nature → neutral (the bag path stores `'adamant'`, so it's fine).
- `calculateCatchMechanics` → DC: fallback rate 150 = 8; at 1 HP = 4; rate 3 = 16; rate 3 at 1 HP asleep = 13; rate 255 = 6.
- `applyPokemonItemEffect` over 29 PokéAPI items (results quoted in 2.2, 3.5, 6.1, 6.2, 8.1); TM Surf on Pikachu is accepted.
- `turnUpdates` → `launchResetUpdates`: an eaten Sitrus Berry is back the next battle. `buildCombatants` gives back pp 35 for a stored pp 30. `restUpdates` writes `current_pp`.
- `fetchEvolutionOptions` (live) for gimmighoul, machoke, meowth, meowth-galar, nincada, tyrogue, primeape, bisharp, pikachu, eevee, toxel, dunsparce, kubfu, milcery, mantyke, karrablast. Results are quoted in section 4.
