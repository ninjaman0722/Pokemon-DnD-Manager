# PS parity audit, Oct 2026: battle mechanics (turn flow, regressions, PS tests, coverage)

Baseline: `76cbfc9` (main, Oct 24 2026). Reference: Pokémon Showdown clone at `1454689` (Oct 5 2026).
Scope: what the first audit (per move / ability / item) didn't cover: the turn as a whole, regressions after the
id / registry / forms refactors, PS's own `test/sim` scenarios replayed against our engine, and handler coverage.
Out-of-battle mechanics are in `OUTSIDE.md` (separate audit).

**Method.** Everything below was run through the real engine. Nothing in `src` was touched.
- The probes are throwaway vitest files in `$TMPDIR/probe` (not committed). They use a scratch config (`root` = repo, `include` = the probe dir).
- Most call `resolveTurn` directly, with the turn's state carried into the next turn.
- The rest run the production chain (`engine/__tests__/helpers/homebrewE2E.ts`: Firestore-shaped docs → `startHomebrewSync` → `buildCombatants` → `resolveTurn`).
- Official moves are built the way `fetchMoveData` builds them (`withShowdownData` over `psMoves.json`).
- Fixture: L50 with every stat 120 (base 100). HP is 200 unless stated. Types are Normal unless stated. The player is faster.
- So a neutral hit deals `floor(22·BP/50)+2`; Tackle with STAB = 28.
- Every expected number is hand-derived from the PS source cited next to it. Where my first derivation was wrong, the corrected PS rounding is noted (e.g. `modify` rounds 30.75 → 31).

**Battle formats the app supports.** There are two sides (`player` / `opponent`).
- Each side has N active slots, where N = the larger number of trainers on either side (`pages/BattleSetup.tsx:50` `active_slots_count`; `pages/DMBattlePage.tsx:223`).
- In practice that means singles (1 v 1), doubles / multi (2 trainers a side), and triples-like layouts with 3+ trainers.
- There is no free-for-all (no third side). FFA-only PS tests were skipped.

## Summary

| | count |
|---|---|
| Gaps found (this audit) | **16**: 4 high, 6 med, 6 low |
| Known gaps re-confirmed (already in SHOWDOWN_REFERENCE "Known gaps", not counted) | 4 |
| PS `test/sim` scenarios replayed | **121** valid: 110 pass, 10 fail, 1 partial (+1 invalid probe, 2 superseded by re-runs) |
| Earlier FIXED findings re-verified (regression sample) | **48**: 39 dedicated (`reg`) + 9 PS scenarios that hit refactored paths (A14, A16, A17, A20, A28, I1, I9, I13, Q3); 5 fail |
| Turn-flow checks (§1) | 32 checked: 24 match PS, 8 don't (G1, G2, G5, G6, G10, G11, G12, G16) |
| Coverage | moves: 0 gameplay gaps (the script's 6 are false positives / no-effect moves); abilities: 311/311 present, 3 badge-only; items: every standard Gen 9 held item present (70 missing are all `Past`) |

### Gaps, ranked by how often they come up at a real table

| # | sev | category | gap | probe |
|---|---|---|---|---|
| G1 | high | turn flow / switching | U-turn, Volt Switch, Flip Turn, Parting Shot, Baton Pass, Shed Tail, Eject Button, Eject Pack and Emergency Exit switch at the **end of the turn**, so the pivoting Pokémon takes the rest of the turn's hits and residuals | T1, F2, F4 — FIXED 05a96dd |
| G2 | high | turn flow / charge moves | Two-turn moves aren't locked in. Picking another move on turn 2 leaves Fly/Dig/Dive/Phantom Force **invulnerable for good**, and a charged Solar Beam fires later with no charge | T11, R3 — FIXED 1caedc4 |
| G3 | high | move / immunity | Thunder Wave paralyzes Ground types | Q15 — FIXED d28dddd |
| G4 | high | move / damage | Knock Off never gets its 1.5× power against an item holder | M22 — FIXED f4f8f3c |
| G5 | med | turn flow / order | Speed ties are never rolled (move order, switch-in order, residuals): the earlier Pokémon in the list always wins | T2, T17 — FIXED 8ae9175 |
| G6 | med | turn flow / PP | PP isn't enforced and Struggle doesn't exist: a 0-PP move still runs; Struggle isn't typeless | code + M25 — FIXED a95ce45 |
| G7 | med | ability / switch-in | Neutralizing Gas doesn't stop a switching-in Intimidate (or any `on_enter_field` ability) | A20, A20b — FIXED 057856d |
| G8 | med | item / regression | White Herb doesn't undo the holder's own drops (Close Combat, Draco Meteor, Shell Smash) | I13, WH-cc — FIXED 416c52f |
| G9 | low | move / fail check | Healing moves don't fail at full HP (Recover, Roost...), so Stomping Tantrum misses its boost and Roost still drops Flying | I30, M18, M44 — FIXED 46216ff |
| G10 | med | turn flow / faints | Faint replacements enter at the **start of the next resolve**, so their hazards, Intimidate and weather happen after both sides have chosen | T16 — FIXED 1271880 |
| G11 | low | turn flow / order | Mega Evolution runs before switches (PS: switch 103 < megaEvo 104): a switching-in Drizzle beats Mega Charizard Y's Drought | F1 — FIXED a32f295 |
| G12 | med | doubles / targeting | A single-target move can't be aimed at an ally (Heal Pulse, Pollen Puff, Instruct, Decorate, Skill Swap on the partner) | code + PokéAPI — FIXED 584291c |
| G13 | low | forms / regression | `form_suffix` form changes build species ids that don't exist (`mimikyu-disguised-busted`, `eiscue-ice-noice`); Minior always becomes `minior-red` | R1, R2, A28 — FIXED a18753e |
| G14 | low | field / items | Magic Room doesn't stop end-of-turn item effects (Leftovers, Black Sludge, Orbs) | Q12b — FIXED 5f1f227 |
| G15 | low | log | Residual damage log names the holder's ability as the source ("took 12 damage from a's Speed Boost!" for sandstorm) | R1, R2 — FIXED 95b7929 |
| G16 | low | targeting / triples | No adjacency with 3+ actives a side: spread moves hit everyone and any foe can be targeted | code — DECIDED (Decision 12, free-roaming): no adjacency; the DM unticks spread targets out of range, 3df3591 |

Ranking note: G1–G4 hit common singles play (pivots, Knock Off and Thunder Wave are staples). G10 and G5 come up every few turns, though the result is usually only shown late or ordered by list position. G12 and G16 need doubles or triples.

---

## 1. Turn flow vs PS `sim/battle.ts`, `battle-queue.ts`, `battle-actions.ts`

| area | check | result | evidence |
|---|---|---|---|
| order | priority brackets beat Speed; Trick Room reverses only within a bracket | ✓ | T3 / T3b: Quick Attack still first under TR |
| order | Trick Room also reverses switch-in ability order | ✓ | `TurnResolver.ts:65-66` (PS trickroom.js:3rd test) |
| order | Quick Claw / Custap = fractional priority with a DM roll (20%) | ✓ | F3 (`movesFirst_a` at 20%), I16 |
| order | gen 8+ dynamic speed re-sort after each action | ✓ | `turnActions.ts:34-50`; existing `DynamicSpeed.test.ts` |
| order | Mega form's Speed / new ability (Prankster) apply the turn it Mega Evolves | ✓ | Q3; `MegaEvolution.test.ts` (PS turn-order.js:13,50) |
| order | **speed ties → random (rollFor)** | ✗ **G5** | T2, T17 |
| order | **Mega Evolution after switches** | ✗ **G11** | F1 |
| switch | voluntary switch before moves, ordered by the switcher's Speed | ✓ | `turnPlan.ts:108-122` (PS turn-order.js:174) |
| switch | hazards on entry (Stealth Rock 4×, Spikes, Toxic Spikes absorbed, Boots) | ✓ | M4, M31, M5, I9 |
| switch | trapping (Shadow Tag) | ✓ | R31 |
| forced | Roar / Dragon Tail / Red Card drag in at once, and later moves at the slot hit the newcomer | ✓ | T15, I12 |
| forced | **U-turn / Volt Switch / Baton Pass / Eject Button / Eject Pack / Emergency Exit switch at once** | ✗ **G1** | T1, F2, F4 |
| forced | **faint replacements enter at the end of the turn** | ✗ **G10** | T16 |
| faints | a Pokémon that faints before acting doesn't act | ✓ | T8 |
| faints | Explosion double KO: both replacements queued; Destiny Bond; Perish Song KOs at the 4th residual | ✓ | T10, M14, M15 |
| residual | full end-of-turn order (table below) | ✓ | R1, R2 |
| residual | weather on its final turn ends before chip damage | ✓ | Q4 (PS weather.js:57) |
| PP | **0 PP blocks the move; Struggle when nothing has PP** | ✗ **G6** | code |
| charge | recharge turn after Hyper Beam | ✓ | M7, T11 |
| charge | **charge turn locks the user into the move** | ✗ **G2** | T11, R3 |
| lock | Outrage locked 2–3 turns (DM roll), then confused | ✓ | M35, T11 (`lockTurns_a`) |
| targeting | a single-target move retargets when its foe fainted earlier in the turn | ✓ | T12 |
| targeting | Follow Me / Rage Powder redirect; self-targeting moves aren't redirected; Grass types ignore Rage Powder | ✓ | T7, M29, M30 |
| targeting | Lightning Rod redirect + absorb + boost (one holder) | ✓ | A2 |
| targeting | **ally as the target of a single-target move** | ✗ **G12** | code |
| targeting | **adjacency (3+ a side)** | ✗ **G16** | code |
| spread | 0.75 when the move has >1 target at the start (PS `trySpreadMoveHit` :547), even if one is protected or immune; none in singles | ✓ | T6, T6b, T14, T14b, Q19 |
| spread | Earthquake / Surf hit the ally | ✓ | T6, Q19 |
| ally | Helping Hand 1.5× (priority +5) | ✓ | T13 |
| ally | After You moves the target next; Quick Guard / Wide Guard | ✓ | M21, Q1, Q2 |
| status | sleep / paralysis order (Speed halved after other modifiers) / freeze thawed by Fire | ✓ | Q13, Q14, Q11 |
| crit | crit ignores −Atk / +Def stages | ✓ | Q5 |

**Residual order.** PS's onResidualOrder / SubOrder list (all 136 handler orders in `data/{abilities,items,moves,conditions}.ts`) compared with `src/engine/data/residualOrder.ts`:
- **It matches every standard Gen 9 entry.** Weather 1, Future Sight 3, Wish 4, Grassy heal 5.2, Healer / Hydration / Shed Skin 5.3, Leftovers / Black Sludge 5.4, Aqua Ring 6, Ingrain 7, Leech Seed 8, poison 9, burn 10, Nightmare 11, Curse 12, binding / Salt Cure 13, Octolock / Syrup Bomb 14, Taunt 15 ... Roost 25, screens 26.x, rooms / terrain 27, Uproar 28.1, the 28.2 abilities, Orbs / Sticky Barb 28.3, Eject Pack / herbs / form abilities 29.
- **The sort key is PS's `comparePriority`:** order, then speed, then subOrder (`residuals.ts:281`).
- **Probe R1** put ten effects on one Pokémon. They ran weather → Grassy → Leftovers → Aqua Ring → Ingrain → Leech Seed → poison → Curse → Salt Cure → binding, as in PS. R2 interleaves two Pokémon by Speed per slot.
- **Differences** (none gameplay-relevant today):
  - Gravity (27.2), Wonder Room (27.5) and Magic Room (27.6) all count down at 27.1. Only the order of the "ended" messages differs.
  - Fire Pledge's damage (PS 5.1) would sort at the side slot 26.8 unless its rule carries `residual_order`. Pledges aren't modelled (a known gap).
  - Mud Sport / Water Sport are Past moves.

## 2. Regression sample (earlier FIXED findings re-run through the refactored paths)

**What was sampled.** 48 earlier fixes, chosen to stress:
- species ids and forms as rows: Mimikyu, Eiscue, Galarian Darmanitan, Minior, Wishiwashi, Morpeko, Palafin, Aegislash, Castform, Meloetta, Battle Bond Greninja, Cramorant, Zygarde;
- species-gated items: Thick Club on Alolan Marowak, Adamant Orb, Metal Powder, both plain and transformed;
- copying: Transform, Imposter, Trace, Illusion, Skill Swap;
- Megas, Primals and Crowned forms: Charizard Y, Kangaskhan, Banette, Kyogre, Groudon, Zacian;
- registry keys and multi-word ids: King's Rock, Shadow Tag, Sand Stream, Choice Scarf, Klutz, Sticky Hold, Unnerve, Booster Energy;
- campaign overlays and homebrew `hb-` entries through the production sync: an override of Leftovers and its removal, a homebrew ability, a homebrew multi-word held item.

**Results.**
- 43 pass.
- 5 fail:
  - Mimikyu / Eiscue species ids: R1, R2 and A28 (G13, a regression from the species-id rework);
  - White Herb on self drops: I13 (G8);
  - Neutralizing Gas vs entering abilities: A20 (G7; the first audit recorded "no finding").

The 39 dedicated probes are in Appendix B; the 9 PS scenarios are in Appendix A.

## 3. PS's own tests replayed

**What was replayed.** 121 valid scenarios taken from `test/sim/moves/*` (42), `test/sim/abilities/*` + `items/*` (59) and `test/sim/misc/*` (turn-order, weather, statuses, critical, recoil, ohko, target-resolution; 23 rows including 2 re-runs).
- Each one was picked because it's in a format we support and isn't a Deliberate difference.
- Skipped: Gen 1–7-only tests; Z-moves, Dynamax and Tera beyond Ogerpon / Terapagos; FFA; Pursuit and Sky Drop (Past); the Sleep Talk tests (a known gap).

**Results.** 110 pass. The fails are M22 (G4), M25 (G6), M44 + I30 (G9), A20 (G7), A28 (G13), I13 (G8), Q12b (G14), Q15 (G3), Q21 (known: Sleep Talk). Tables in Appendix A.

## 4. Coverage

**Moves.** `node scripts/list-unhandled-moves.mjs` lists 6 standard Gen 9 moves:
- **False positives:** Wide Guard and Quick Guard. Both work, as side guards read by the executor (Q1, Q2); the script doesn't see that path.
- **No battle effect:** Celebrate, Happy Hour, Splash.
- **Hyperspace Fury:** its fail-unless-Hoopa-Unbound check is missing. Low: Hoopa-Unbound only.
- **Gameplay-relevant unhandled moves: 0.**

**Abilities.** Ran a dump of `AbilityMechanics` against PS `data/abilities.ts` (Gen 9, non-CAP / LGPE / Future):
- 311 of 311 present.
- Badge-only (no rules beyond a turn-start badge): Ball Fetch, Honey Gather and Run Away. None has a PS battle effect: PS doesn't model fleeing or items found after battle.
- **Gameplay-relevant missing abilities: 0.**

**Items.** Every PS item with a battle handler is in `ItemMechanics` except 70, and all 70 are `isNonstandard: "Past"`:
- 17 type Gems (Normal Gem is present);
- 17 Memories and 4 Drives (no Silvally / Genesect in Gen 9);
- Z-Crystals (out of scope by FIX_PLAN);
- the Gen 2 berries and bows.
- Blue Orb / Red Orb also show up in the dump, but they work through `engine/transformations.ts` (R27, R28).
- **Gameplay-relevant missing items: 0.**

## Gap details

### G1 [high] [turn flow / switching] Pivot switches happen at the end of the turn, not right after the move
- **FIXED 05a96dd**: the switch runs right after the action (runPivotSwitches; the trainer's pick is the turn-preview choice pivotSwitch_<id>); Baton Pass / Shed Tail pass at the switch. Residual-time Emergency Exit / Eject Pack still use REPLACEMENT (see G10).
- **PS:**
  - The Pokémon's `switchFlag` is set by the move (`data/moves.ts:20268` uturn `selfSwitch: true`; partingshot, voltswitch, flipturn, batonpass, shedtail, teleport) or the item / ability (`data/items.ts:1680-1694` ejectbutton `target.switchFlag = true`; ejectpack; emergencyexit).
  - Right after that action, `sim/battle.ts:2875-2913` runs `makeRequest('switch')` mid-turn. The replacement switches in before the next action runs.
  - Later moves aimed at that slot hit the newcomer, and the newcomer, not the pivot, gets the end-of-turn residuals.
- **Ours:**
  - `turn/moveRun.ts:115-130` `addPendingPivot` only queues the switch.
  - The pivot stays in `activeStates` for the rest of the turn. `turnActions.ts:66` skips its own later action, but foes still hit it.
  - `turn/turnEnd.ts:94-102` turns pendingPivots into a `REPLACEMENT` phase after the residuals, and `battleSetup.ts:421-457` (`resolveReplacement`) swaps it in.
  - Dragging moves already switch at once (`moveRun.ts:135-166` dragOut, with a `forcedSwitch_<id>` choice roll), so the in-line path exists.
- **Probes:**
  - T1: fast `a` U-turns, slow `f` Tackles `a`. Got a 172 / bench b 200 / phase REPLACEMENT; PS: b takes the 28.
  - F2 (doubles): `f` holds an Eject Button, a and b both Tackle f. Got f 144 (hit twice), Eject queued for the end; PS: the replacement takes b's hit (f 172).
  - F4: Baton Pass, then the foe's Tackle lands on the passer (a −28).
- **Fix:** resolve the switch where the flag is set, through the same path as `dragOut`. The player's pick of replacement comes from a `rollFor(pivotSwitch_<id>, choices: benched)` choice, so the dry run and preview ask for it like any other answer.
  - Then run the switch-out (`on_switch_out`, volatile clear, Natural Cure / Regenerator) and `handleEntryFieldResolution` for the newcomer.
  - Retarget the remaining actions aimed at the slot (`replaceInSlot` + `redirectMap`).
  - Pass Baton Pass / Shed Tail state at once (the `passedState` logic in `turnEnd.ts:35-45`).
  - Drop the end-of-turn REPLACEMENT phase for pivots.
- **Tests to add:**
  - official U-turn: the foe's Tackle hits the replacement;
  - Eject Button in doubles;
  - Baton Pass +2 Atk arrives before the foe moves;
  - the residual (Leftovers / poison) lands on the replacement, not the pivot;
  - a homebrew `pivot_move` the same.

### G2 [high] [turn flow / charge moves] Two-turn moves don't lock the user in
- **FIXED 1caedc4**: charging_<move> carries move + target and locks like lockedmove (forced move, no PP, can't switch; other moves greyed 'Locked'); an aborted charge turn drops the charge.
- **PS:**
  - `data/conditions.ts:287-317` twoturnmove `onLockMove` forces the charged move next turn, at the turn-1 target.
  - The player can't pick another move or switch (sim/side.ts: a locked move becomes the only choice).
  - The test is test/sim/misc/twoturnmoves.js:13.
- **Ours:**
  - `turn/moveSetup.ts:26-35` clears `charging_<move>` / `semi_invulnerable_*` only when the same move is used again.
  - `turn/turnActions.ts:89-98` forces only `lockingStatus` (lockedmove / Uproar).
  - The pickers (`disabledMoveReason`, `battleSetup.ts:464`) don't grey anything out, and no UI code mentions charging.
- **Probes:**
  - T11: Solar Beam turn 1, then `Tackle` queued on turn 2: "a used Tackle!" ran. `charging_solar-beam` stays, so the next Solar Beam fires with no charge turn.
  - R3: Fly turn 1, Tackle turn 2. The foe's Tackle on turn 2 and turn 3 both log "a is invulnerable!". Even a's own Splash on turn 3 is "invulnerable"; `semi_invulnerable_flying` never ends.
- **Fix:**
  - Give `charging_<move>` a `locks_move` passive (`move`, `target_id` from turn 1) so `lockingStatus` / `turnActions.ts:92` forces it.
  - Add the charge to `disabledMoveReason` so the other moves and Switch are greyed out.
  - Clear both statuses on switch-out (already done) and when the charged move is used.
- **Tests:** Fly turn 2 with Tackle queued → Fly hits and the user is no longer invulnerable; Solar Beam turn 2; a homebrew `charge_move`.

### G3 [high] [move / immunity] Thunder Wave ignores Ground immunity
- **FIXED d28dddd**: psMoves.json keeps ignoreImmunity: false; hitSteps checks it before accuracy (no hit roll). Move editor box for homebrew.
- **PS:**
  - `data/moves.ts:19591` thunderwave sets `ignoreImmunity: false` (line 19601). Status moves otherwise ignore immunity (`sim/dex-moves.ts:498`).
  - `hitStepTypeImmunity` (`sim/battle-actions.ts:651-652`) therefore makes Ground types immune.
  - It is the only standard status move with this flag (a scan of data/moves.ts finds thunderwave and futuresight).
- **Ours:**
  - `turn/hitSteps.ts:350` computes type effectiveness only for non-status moves.
  - `scripts/build-ps-data.mjs:65` copies `ignoreImmunity` only when it's truthy, so psMoves.json's thunderwave has no flag.
- **Probe:** Q15. Thunder Wave on a Ground-type `f` leaves `[Paralyzed]` (expected none).
- **Fix:** keep `ignoreImmunity: false` in build-ps-data, and in hitSteps run `getMoveTypeMultiplier` for a status move whose `ignoreImmunity === false` ("It doesn't affect…"). Expose it as a Move editor flag so homebrew status moves can opt in.
- **Tests:** Thunder Wave vs Ground → no status and no roll; vs Normal → paralysis; Electric still immune via status_immunities.

### G4 [high] [move / damage] Knock Off has no 1.5× boost
- **FIXED f4f8f3c**: passive multiply_base_power 1.5 with check_held_item 'Removable Item' (itemLockedTo).
- **PS:** `data/moves.ts:9959` knockoff.onBasePower: `if (target.getItem().id && !target.takeItem ...)`, i.e. chainModify(1.5) when the item can be removed.
- **Ours:** `data/MoveMechanics.ts:1386-1393` has only the discard, with the comment "the 1.5x BP (onBasePower) is not modelled".
- **Probe:** M22. Knock Off into a Leftovers holder dealt 30. PS: 65×1.5 → 97 BP → floor(22·97/50)+2 = **44**.
- **Fix:** add a passive `multiply_base_power` 1.5 rule with conditions "the target holds an item" and "not locked to it" (`itemLockedTo`: Mega Stones, Z, Rusted Sword, Booster Energy on a Paradox, Ogerpon masks).
- **Tests:** official 44 / 30 without an item, and no boost against a Mega Stone holder of its Mega; a homebrew move with the same rule.

### G5 [med] [turn flow / order] Speed ties are never rolled
- **FIXED 8ae9175**: planTurnActions / resortQueue roll speedTie_<id>_<id> per tied pair (unanswered: field order). Start-of-turn switch-ins and residual ties keep list order (SHOWDOWN_REFERENCE Known gaps).
- **PS:** `sim/battle.ts:433-460` `speedSort` collects tied entries and shuffles them (prng). This applies to the action queue, switch-in order (`:472`) and residual handlers (`:511`).
- **Ours:** all four sorts are stable, so a tie goes to whoever comes first in `active_pokemon_ids`:
  - `turn/turnPlan.ts:122`;
  - `turn/turnActions.ts:48` (re-sort);
  - `TurnResolver.ts:65` (switch-ins);
  - `turn/residuals.ts:40,281`.
- **Already known:** SHOWDOWN_REFERENCE "Known gaps" lists the re-sort and residual ties, but not the initial order or switch-ins.
- **Probes:** T2 / T17. Two 120-Speed Pokémon: the order follows the list order (`f` first when listed first), and no roll key is recorded.
- **Fix:** when two actions in the same bracket tie on initiative, `rollFor('speedTie_<a>_<b>', choices)` who goes first. Store the answer so resortQueue / residuals reuse it.
- **Test:** a tied pair records one roll, and the answer flips the order.

### G6 [med] [turn flow / PP] PP is not enforced; there is no Struggle
- **FIXED a95ce45**: 'No PP' greys a move; a 0-PP move fails; mustStruggle -> typeless Struggle (both pickers offer it).
- **PS:**
  - `sim/side.ts:700-707`: with no usable move left, the action becomes Struggle.
  - A 0-PP move can't be chosen (`pokemon.getMoves` sets disabled).
  - Struggle is typeless (`data/moves.ts:18224` struggle.onModifyMove `move.type = '???'`) with recoil `round(baseMaxhp/4)` (`sim/battle-actions.ts:1370-1378`).
- **Ours:**
  - `turn/movePreparation.ts:30-34` only logs "is out of PP" and the move runs.
  - `battleSetup.ts:464` `disabledMoveReason` has no PP check, so `CombatantActionMenu.tsx:104-117` and `TrainerActionTabs.tsx:44-53` offer 0-PP moves.
  - Nothing ever queues Struggle.
  - MoveMechanics has Struggle's recoil, but the move loads as Normal. Probe M25: Struggle into Shedinja was blocked by its Ghost type (PS: hits, KO).
- **Fix:**
  - Add "No PP" to `disabledMoveReason`.
  - When every move is disabled, offer a Struggle action (`withShowdownData` Struggle with type `???`, ignored by the type chart).
  - Make the executor refuse a 0-PP move with "no PP left".
- **Tests:** a 0-PP move greyed out; all 0 PP → Struggle hits a Ghost for typeless damage and recoils 50 of 200.

### G7 [med] [ability / switch-in] Neutralizing Gas doesn't stop entering abilities
- **FIXED 057856d**: broadcastBattleEvent skips a suppressed ability's rules (isAbilitySuppressed) for every event, entries included.
- **PS:**
  - `data/abilities.ts:2906` neutralizinggas (`onSwitchInPriority: 2`) runs before other switch-in abilities.
  - While it's active, `pokemon.ignoringAbility()` is true for every other Pokémon, so Intimidate's onStart never runs.
- **Ours:**
  - `turn/TurnShared.ts:639-654` broadcasts `on_enter_field` for the entering Pokémon without `isAbilitySuppressed` (`CombatantProperties.ts:208`).
  - The residual loop (`residuals.ts:143`) and `TurnShared.ts:260` do check it.
- **Probes:**
  - A20: both leads enter; the Gas holder still gets "a's attack fell!".
  - A20b: the Gas holder is already out and an Intimidate lead enters; still −1.
- **Fix:** skip a suppressed ability's `on_enter_field` rules in handleEntryFieldResolution, and run `suppress_field_abilities` holders first among simultaneous entries.
- **Tests:** official Intimidate vs Gas → 0; a homebrew `suppress_field_abilities` copy.

### G8 [med] [item / regression] White Herb ignores the holder's own stat drops
- **FIXED 416c52f**: afterMove runs the stat-drop check for the user after its on_after_move self drops (residual-29 slot not added).
- **PS:** data/items.ts whiteherb restores negative boosts on `onAnyAfterMove`, `onAnySwitchIn` and `onResidual` (order 29, `items.ts:7702`).
- **Ours:**
  - The `items.ts:1063` entry fires for Intimidate (it restored the drop and was consumed).
  - The user's self drops come from ShowdownMoveRules' `on_after_move` self boosts. They never reach the stat-drop check, and the residual-29 slot didn't fire either.
  - The first audit noted "It triggers ... on own stat drops" (`items-status-field.md:330`). That is no longer true.
- **Probes:**
  - I13 / WH-cc: Close Combat with White Herb ends at Def −1 / SpD −1 with the herb still held.
  - WH-draco: SpA −2.
- **Fix:** run `checkAndTriggerStatDropMilestones` for the user after `afterMove.ts` applies self drops, and give White Herb its residual-29 rule.
- **Tests:** Close Combat / Shell Smash + White Herb → drops undone, herb used; a homebrew item with the same rule.

### G9 [low] [move / fail check] Healing moves don't fail at full HP
- **FIXED 46216ff**: prepareMove fails an official heal move on a full-HP target (last_move_failed).
- **PS:** `sim/battle-actions.ts:1190-1195`: `if (target.hp >= target.maxhp) { add('-fail'); ... continue }`, so the move fails. That sets Stomping Tantrum / Lash Out, and Roost's volatile never starts. Test: test/sim/moves/roost.js:13.
- **Ours:** the PS `heal` becomes a `restore_hp` rule (ShowdownMoveRules) that heals 0 and the move counts as successful.
- **Probes:**
  - I30: Recover at full HP has `last_move_failed` false.
  - ST1: Roost at full HP logs "restored 0 HP", "roosted on the ground" (Flying removed).
  - M44: a following Stomping Tantrum dealt 35 (PS 68).
- **Fix:** in the move-heal path (`restore_hp` with `rounding: Round` from a move), fail the move when the target is at max HP and skip the rest of its effects.
- **Test:** Recover / Roost at full HP fail; Stomping Tantrum doubles afterwards.

### G10 [med] [turn flow / faints] Faint replacements enter at the start of the next resolve
- **FIXED 1271880**: resolveReplacementEntries runs at the DM's last replacement pick and is saved; falls back to the next resolve when an entry needs a roll or a replacement faints on entry. Browser check pending.
- **PS:** after the residuals, `sim/battle.ts:2842-2847` (`checkFainted`) asks for replacements, and `runSwitch` runs their switch-ins (hazards, Intimidate, weather, Primal Reversion) before the next turn's choices.
- **Ours:**
  - `battleSetup.ts:421-457` `resolveReplacement` only swaps ids and builds `turn_order` from the pre-entry speeds.
  - The entry runs at the start of the next `resolveTurn` (`TurnResolver.ts:29-31, 58-71`), after both sides have queued.
- **Probe:** T16. An Intimidate replacement after a KO: the foe's Atk is unchanged when the turn ends and the phase is REPLACEMENT. The drop appears only once the next turn is executed.
- **Effect at the table:** players choose moves without seeing hazard damage, the new weather or terrain, Intimidate, or a Primal form. A replacement KO'd on entry by hazards already holds a queued action. Outcomes mostly match PS; the information doesn't.
- **Fix:** run `resolvePendingEntries` (and its rolls) when the last replacement is chosen. That means running it inside the DM's replacement step as a small resolve with its own roll prompt, then saving the results.
- **Test:** replacement with Intimidate → the foe is −1 in the saved state before the next turn; one with Drought sets Sun.

### G11 [low] [turn flow / order] Mega Evolution happens before switches
- **FIXED a32f295**: runTurn runs the queued transformations just before the first action that isn't a switch or Bag item, then re-sorts the queue (MegaEvolution.test.ts G11: Drizzle switch-in vs Mega Charizard Y ends in sun).
- **PS:** `sim/battle-queue.ts:182-188` orders runSwitch 101, switch 103, megaEvo 104, terastallize 106. Switches go first.
- **Ours:** `TurnResolver.ts:35` runs `resolveQueuedTransformations` before `runTurn`, so before any SWITCH action.
- **Probe:** F1. Charizard Mega Evolves while the foe switches in a Drizzle Pokémon: we end in Rain (Drought, then Drizzle). PS ends in Sun (Drizzle on the switch, then Drought).
- **Fix:** run the transformations after the switch / item bracket, still before the first move.
- **Test:** the F1 scenario ends in Sun.

### G12 [med] [doubles / targeting] Single-target moves can't target an ally
- **FIXED 584291c**: getTargetOptions(selected-pokemon) lists allies after foes.
- **PS:**
  - Target `normal` covers any adjacent Pokémon, ally included; `any` covers anyone.
  - Heal Pulse `any` (`data/moves.ts:8399`), Pollen Puff `normal` (:13562), Instruct (:9641), Decorate (:3391), Skill Swap (:16590).
- **Ours:**
  - `battleSetup.ts:247-272` `getTargetOptions('selected-pokemon')` returns foes only.
  - PokéAPI gives all five moves `selected-pokemon` (checked live, Oct 24 2026).
  - Both the DM banner (`DMBattlePage.tsx:97`) and the trainer panel use this.
- **Effect:** in doubles / multi you can't Heal Pulse or Pollen Puff your partner, Instruct it, Decorate it, or Skill Swap with it.
- **Fix:** for `selected-pokemon`, include living allies (not the user) in `potentialIds`; the default selection stays the first foe.
- **Test:** getTargetOptions lists the ally; Pollen Puff on an ally heals 50% (PS pollenpuff.onHit).

### G13 [low] [forms / regression] `form_suffix` builds species ids that aren't PokéAPI rows
- **FIXED a18753e**: suffixedSpecies swaps form segments to land on PokéAPI rows; Shields Down uses form_suffix / strip_suffix '-meteor'.
- **PS / PokéAPI:** the forms are `mimikyu-busted`, `eiscue-noice` and `minior-<colour>`. The default rows are `mimikyu-disguised`, `eiscue-ice` and `minior-<colour>-meteor` (`data/pokeapiSpecies.json`).
- **Ours:**
  - Disguise uses `form_suffix: "-busted"` (`abilities.ts:1309,1337`) and Ice Face `"-noice"` (`abilities.ts:2492`). These are appended to the real species ids.
  - Shields Down hardcodes `minior-red-meteor` / `minior-red` (`abilities.ts:4804,4815`), so every Minior colour becomes red.
- **Probes:** R1 gives `mimikyu-disguised-busted` and R2 / A28 give `eiscue-ice-noice` (the HP effects are right).
- **Effect:** `form_stats` prefetch (`formTargets.ts`), the sprite, and any exact `check_species` miss the form. A regression from the species-id switch to PokéAPI slugs.
- **Fix:** name the target species (`species_id: mimikyu-busted` / `eiscue-noice`), or swap the suffix rather than append it. Minior: derive the core id from its own id.
- **Test:** each form change lands on an id in pokeapiSpecies.json, Minior-Blue included.

### G14 [low] [field / items] Magic Room doesn't stop end-of-turn item rules
- **FIXED 5f1f227**: residual item rules read heldItemRules (Magic Room).
- **PS:** `sim/pokemon.ts:882` ignoringItem is true under `pseudoWeather['magicroom']` (or Embargo). Leftovers / Black Sludge / Orbs do nothing.
- **Ours:** `turn/residuals.ts:119` reads `getItemTriggers(c)`, not `heldItemRules(c, state)` (`CombatantProperties.ts:39`, which applies Magic Room).
- **Probe:** Q12b. Magic Room set this turn (`room: "Magic Room"`), Leftovers still +12.
- **Fix:** use `heldItemRules` in the residual loop.
- **Test:** Leftovers under Magic Room: no heal.

### G15 [low] [log] Residual damage names the holder's ability as its source
- **FIXED 95b7929**: residuals pass effect_source; deal_damage names it.
- **Ours:** `rules/actions/damage.ts:66` prints `took N damage from <user>'s <ability>!` for any `deal_damage` without its own text.
- **Probes:**
  - R1: "a took 12 damage from a's Speed Boost!" (sandstorm), before the sandstorm line.
  - R2: "a took 25 damage from a's None!" (poison).
- **Fix:** label it with the rule's source (weather, status) or drop the generic line when the rule logs its own.
- **Test:** sandstorm chip logs no ability name.

### G16 [low] [targeting / triples] No adjacency with 3+ active Pokémon a side
- **DECIDED + BUILT 3df3591** (TARGET.md Decision 12, free-roaming): no positions or adjacency. A spread move's preview carries `spread {candidates, selected, key}`; Resolve round shows a chip per legal target (all ticked), and the DM's list (`spreadTargets_<user>_<Move>`) is what planTurnActions aims at. 0.75 applies only when more than one target is hit (BattleAudit.test.ts "Decision 12").
- **PS:** in triples, adjacent-only targets (`normal`, `allAdjacentFoes`, `allAdjacent`) skip the far slot. Test: test/sim/misc/target-resolution.js:93.
- **Ours:** `getTargetOptions` (`battleSetup.ts:247-272`) has no positions, so with 3 trainers a side (`BattleSetup.tsx:50`) every foe is a valid target and spread moves hit all.
- **Fix:** if triples are meant to be supported, give slots positions and filter non-adjacent targets for adjacent-only target types. Otherwise cap `active_slots_count` at 2.
- **Test:** with 3 a side, Earthquake from slot 0 doesn't hit the far foe.

### Known gaps re-confirmed (already listed in SHOWDOWN_REFERENCE; not counted)
- Sleep Talk calls no move (Q21: 0 damage).
- Speed-tie re-sort and residual ties keep list order (part of G5).
- Lightning Rod / Storm Drain with several holders: the first one wins.
- Pledges aren't modelled.

## Not covered (stopped at the tool budget)
- PS `misc/faint-order.js` winner checks (who wins when both last Pokémon faint to recoil / Destiny Bond / Rocky Helmet). The app's battle-end logic wasn't probed.
- Revival Blessing, Commander, Ally Switch slot-following, Sky Drop / Pursuit (Past), Ogerpon / Terapagos Tera.
- Accuracy / evasion stage tables and confusion self-hit numbers. The first audit and the existing tests (`Accuracy.test.ts`, `ConfusionDamage.test.ts`) cover these.
- Binding via the real Wrap move. A hand-made Partially Trapped status without `divisor` dealt `-Infinity`; that is a fixture artefact, since `newStatusEntry` sets the divisor.
- Emergency Exit / Eject Pack mid-turn timing was not probed separately. Same code path as G1.
- A replacement KO'd by hazards on entry (G10): the consequence was not probed.

---

## Re-run triage (Oct 27 2026)

The 14 probe records whose raw `pass` field was false after the fix waves, re-run at HEAD (`42ac372` + G11) with a fresh
probe (`$TMPDIR/bprobe/triage.test.ts`; the original `$TMPDIR/probe` files had been pruned). Every expected value is
re-derived from the PS source; the fixture is the usual one (L50, every stat 120, 200 HP, Normal types unless stated).

| id | case | PS source | expected (hand-derived) | HEAD | verdict |
|---|---|---|---|---|---|
| M6 | U-turn into a Substitute still pivots | test/sim/moves/uturn.js:13; battle-actions.ts selfSwitch | the switch request still comes; sub 50 → 18 (U-turn 32), no HP lost | `['b','f']`, sub 18, HP 200 | **probe bug** (`pass` compared the wrong field); now a mid-turn pivot (G1) |
| M45 | Rage Fist after 3 hits | data/moves.ts ragefist basePowerCallback `50 + 50 * timesAttacked` | (Ghost move into a Normal target: immune) | — | **invalid probe**, superseded by I31: 200 BP vs Psychic, `floor(22·200/50)+2 = 90`, ×2 = 180; HEAD 180 |
| A34 | Parental Bond Tackle | abilities.ts parentalbond; battle-actions.ts modifyDamage `bondModifier` 0.25 (gen 7+) | hit 1: 19 → STAB `modify(19,1.5)` = 28; hit 2: `modify(19,0.25)` = 5 → STAB `modify(5,1.5)` = 7; **35** | 35 | **probe bug** (expected 28 + 9 used 0.5 / skipped the STAB rounding) |
| A35 | Cursed Body asks a roll | abilities.ts cursedbody.onDamagingHit `randomChance(3, 10)` | one 30% roll; yes → the attacker's move is Disabled | roll `chance_on_damage_taken_effect_f` (30%); yes → `disabled` | **probe bug** (looked for a different roll key) |
| I20 | Expert Belt on a super-effective hit | items.ts expertbelt `chainModify([4915, 4096])`; battle.ts `modify` = `tr((tr(v·4915)+2047)/4096)` | Thunderbolt 41, ×2 = 82 → `modify(82, 4915/4096)` = 98 (`psModify(x,1.2)` uses `tr(1.2·4096)` = 4915 too, so the two never differ) | 98 | **probe bug** (129 floored 129.6; PS rounds it to 130) |
| Q6 | Toxic ticks | conditions.ts tox.onResidual `clampIntRange(baseMaxhp/16, 1) * stage`; lib/utils.ts clampIntRange floors | 200 HP: `floor(200/16)` = 12, then 12·2 = **24** (25 would be `floor(200·2/16)`, which PS doesn't do) | 12, 24 | **probe bug** (also pinned by Toxic.test.ts at 100 HP: 6, 12, 18, 24) |
| Q7 / Q7b | Toxic counter resets on switch-in | conditions.ts tox.onSwitchIn `stage = 0` | back in, first tick 12 | Q7b: 12 (Toxic.test.ts "switching out and back in") | **probe bug** (Q7 skipped the entry step; Q7b's other field was the benched copy's `turns_active`) |
| Q12 | Magic Room vs Leftovers | pokemon.ts ignoringItem (`pseudoWeather.magicroom`); items.ts leftovers | no heal: 100 stays 100 | Q12b with the real Magic Room move: 100 (control without it: 112) | **fixed by G14 (5f1f227)**. Q12 still read 112 because its fixture set a guessed field, not `field_effects.room`, so no room was ever up |
| Q18 | Emergency Exit below half | abilities.ts emergencyexit.onEmergencyExit (switchFlag) | 200 → 92 (+6 Tackle 108): switches out mid-turn | `['a','g']`, 92 | **probe bug** (`pass` field). Cosmetic: the "Emergency Exit activated" line prints before the damage line |
| Q19 | Surf hits the ally too | battle-actions.ts modifyDamage spread `modify(baseDamage, 0.75)` when `targets.length > 1` | 41 → `modify(41, 0.75)` = `tr((41·3072+2047)/4096)` = 31; 169 each | 169, 169, 169 | **probe bug** (170 used round-half-down of 30.75) |
| Q21 | Sleep Talk | data/moves.ts sleeptalk onTry / onHit `this.sample` | Tackle called: 28 | 28 (`calledMove_a` choice) | **fixed since** (8a4e7db, Wave 5). The SHOWDOWN_REFERENCE known-gap line (Sleep Talk, and Endure, which statuses.ts endure.onDamage now covers) was stale; removed |
| R25 | Mega Charizard Y's Drought | data/abilities.ts drought | sun | `Sunshine` | **naming only**: `Sunshine` is the engine's sun (Chlorophyll, Solar Beam, Weather Ball all check it). The real gap in this area was F1 → **G11, fixed a32f295** |
| R26 | Mega Kangaskhan's Parental Bond the turn it Mega Evolves | abilities.ts parentalbond | 2 hits: Atk 145 → `floor(floor(22·40·145/120)/50)+2` = 23 → STAB 34; `modify(23,0.25)` = 6 → STAB 9; 43 | 2 hits, 34 + 9 = 43 | **probe bug** (it counted f's own Splash line "f took 0 damage") |

Real gaps out of the 14: **one** (F1 / G11, Mega Evolution before switches). Two cosmetic log issues noted, not fixed:
Emergency Exit's line comes before the damage line, and a status move aimed at its user (Splash) logs "took 0 damage".
  - FIXED 36e56c3 (the damage line is logged first; status moves log none)

### Live check in the browser (Oct 27 2026)

Throwaway campaign, three trainers (Alpha 3, Beta 3 on the player side; Gamma 4 opposing), a 2 v 2, played through the
DM battle page with real CDP mouse clicks (click_at_xy on element centres). Screenshots: `DOCS/design/screens/audit-battle/`.
The campaign, its trainers, Pokémon and session were deleted afterwards; QA Kanto Run and its player are untouched.

- **Target selection responds to real clicks.** Earlier agents' scripted clicks failed because the default 780×437
  viewport puts the sticky targeting banner over the card centre (`elementFromPoint` hits the banner). At 1400×1000 every
  pick registered (Confirm Targets (1), spread moves pre-tick all: Confirm Targets (3)).
- **Mid-turn pivot prompt** (02): Scizor's U-turn asked "Which Pokémon comes in for scizor?" and Golem came in before
  Sandshrew's Tackle, which then hit Golem (4, not very effective). **Bug found and fixed (e95f8fc):** the choices
  included the partner trainer's Rattata; pivots, drag-ins and Eject Button / Pack now pick only from the Pokémon's own
  trainer (benchCanReplace). Re-checked live: golem / pidgey only.
- **Faint replacement timing** (07): Machop KO'd Meowth; the "Switch-in required" panel appeared at once, and picking
  Ekans dropped Golem's and Machop's Attack (Intimidate) before round 2's choices (att −1 on both cards).
- **Spread-target picker** (04–06): Golem's Earthquake listed Machop (ally), Sandshrew, Ekans, all ticked: "Hits 3 of 3 in
  range (spread: 0.75 each)", Sandshrew 24–28. Unticked Machop: 2 hit, still 0.75. Unticked Ekans too: "Hits 1 of 3",
  Sandshrew 33–36 (no 0.75). Executed: only Sandshrew was hit (36, KO); Machop and Ekans took no Earthquake damage.
  Hand check: Golem Atk 86 at −1 = 57, Sandshrew Def 65: floor(floor(14·100·57/65)/50)+2 = 26, STAB 39 (capped at 36 HP);
  spread `modify(26, 0.75)` = 19, STAB 28.
- Cosmetic, not fixed: roll choice labels are lowercase species slugs ("golem", "u turn"); the Intimidate log lines print
  before "ekans was sent out"; the "att −1" chip is low-contrast red on red; the combat log is page state, so a Vite
  reload mid-battle empties it (the session's `last_round_log` keeps the last round).
  - FIXED 36e56c3 (roll labels via rollName/rollLabel), 094feb6 (switch-in line before Intimidate; `StatStageTag` "Atk −1" in
    --text-core; the combat log saved as `sessions/<room>.action_log`)

## Appendix A: PS `test/sim` scenarios (probe ids; got vs the expected value hand-derived from the PS source)

### moves (`test/sim/moves/*`)

| id | result | scenario | got | expected (hand-derived) | PS source | note |
|---|---|---|---|---|---|---|
| M1 | PASS | Fake Out flinches turn 1, not turn 2 (a HP after t1, after t2) | `[200, true]` | `[200, true]` | test/sim/moves/fakeout.js:13,25 |  |
| M2 | PASS | Substitute costs 50 HP and absorbs Tackle | `[150, true]` | `[150, true]` | test/sim/moves/substitute.js:13,30 |  |
| M3 | PASS | Toxic by a Poison type records no hit roll | `false` | `false` | test/sim/moves/toxic.js:13; data/moves.ts toxic.onPrepareHit |  |
| M4 | PASS | Stealth Rock 4x: 100 of 200 | `100` | `100` | test/sim/moves/stealthrock.js:22 |  |
| M5 | PASS | Toxic Spikes removed by a Poison switch-in, no poison | `[false, 0]` | `[false, 0]` | test/sim/moves/toxicspikes.js:13 |  |
| M6 | PASS | U-turn into a Substitute still pivots | `true` | `true` | test/sim/moves/uturn.js:13 |  |
| M7 | PASS | Hyper Beam forces a recharge turn | `true` | `true` | test/sim/moves/hyperbeam.js:13 |  |
| M8 | PASS | Focus Punch fails after an attack, hits after a status move | `[200, true]` | `[200, true]` | test/sim/moves/focuspunch.js:13,27 |  |
| M9 | PASS | Wish: +100 at the end of the next turn | `[50, 150]` | `[50, 150]` | test/sim/moves/wish.js:13 |  |
| M10 | PASS | Yawn: awake after turn 1, asleep after turn 2 | `[false, true]` | `[false, true]` | test/sim/moves/yawn.js:13 |  |
| M11 | PASS | Taunted (faster user) foe cannot use Swords Dance | `0` | `0` | test/sim/moves/taunt.js:13 |  |
| M12 | PASS | Encored foe repeats Growl instead of Tackle (a HP stays 200) | `200` | `200` | test/sim/moves/encore.js:13 |  |
| M13 | PASS | Disabled Tackle cannot be used next turn | `172` | `172` | test/sim/moves/disable.js:13 |  |
| M14 | PASS | Destiny Bond takes the attacker down | `[0, 0]` | `[0, 0]` | data/moves.ts destinybond.condition.onFaint |  |
| M15 | PASS | Perish Song: faint at the end of the 4th turn counting the use turn | `[999, 999, 999, 0]` | `[999, 999, 999, 0]` | test/sim/moves/perishsong.js:13 |  |
| M17 | PASS | Haze clears both sides | `[0, 0]` | `[0, 0]` | test/sim/moves/haze.js:13 |  |
| M18 | PARTIAL | Roost: fails at full HP; heals 100 | `[200, 150]` | `[200, 150]` | test/sim/moves/roost.js:13,22 | HP right, but Roost at full HP does not fail (see G9) → G9 |
| M19 | PASS | Future Sight hits at the end of turn 3 through Protect for 54 | `146` | `146` | test/sim/moves/futuresight.js:13 |  |
| M20 | PASS | High Jump Kick miss: user loses 100 | `100` | `100` | test/sim/moves/highjumpkick.js:13 |  |
| M21 | PASS | After You: b acts right after a | `["a", "b"]` | `["a", "b"]` | test/sim/moves/afteryou.js:13 |  |
| M22 | FAIL | Knock Off: 44 damage, item gone (Leftovers would heal 25 otherwise) | `[30, false]` | `[44, false]` | test/sim/moves/knockoff.js:13; data/moves.ts knockoff.onBasePower | G4 |
| M23 | PASS | Trick swaps items | `["leftovers", "choice-scarf"]` | `["leftovers", "choice-scarf"]` | test/sim/moves/trick.js:13 |  |
| M24 | PASS | Transform copies types, base Atk 200, +2 Atk; keeps 200 max HP | `[["dragon"], 200, 2, 200]` | `[["dragon"], 200, 2, 200]` | test/sim/moves/transform.js |  |
| M25 | FAIL | Struggle KOs Shedinja; user loses 50 | `[1, 150]` | `[0, 150]` | test/sim/moves/struggle.js:13; sim/battle-actions.ts:1370 | G6 |
| M26 | PASS | Rollout 15 then 28 | `[15, 28]` | `[15, 28]` | test/sim/moves/rollout.js:13 |  |
| M28 | PASS | Explosion 168, user faints | `[168, 0]` | `[168, 0]` | test/sim/moves/explosion.js:13 |  |
| M29 | PASS | Swords Dance under Follow Me still boosts the user | `2` | `2` | test/sim/moves/followme.js:21 |  |
| M30 | PASS | Grass-type Tackle at g ignores Rage Powder (no STAB: 19) | `[200, 181]` | `[200, 181]` | test/sim/moves/ragepowder.js:23 |  |
| M31 | PASS | Spikes 1 layer: 25 | `175` | `175` | data/moves.ts spikes.condition.onSwitchIn |  |
| M32 | PASS | Leech Seed: f -25, a +25 | `[175, 125]` | `[175, 125]` | data/moves.ts leechseed.condition.onResidual |  |
| M34 | PASS | Weather Ball in rain: 69 | `69` | `69` | data/moves.ts weatherball.onModifyType/onModifyMove |  |
| M35 | PASS | Outrage 2 turns then confused | `true` | `true` | test/sim/moves/thrash.js; data/conditions.ts lockedmove.onEnd |  |
| M36 | PASS | Healing Wish: user faints, b enters healed to 200 | `[["a"], 200]` | `[["a"], 200]` | test/sim/moves/healingwish.js:13 |  |
| M37 | PASS | Sucker Punch fails vs Growl | `200` | `200` | data/moves.ts suckerpunch.onTry |  |
| M38 | PASS | Protect blocks; repeat asks a stall roll | `[200, true]` | `[200, true]` | data/moves.ts protect.onPrepareHit; conditions.ts stall |  |
| M39 | PASS | Counter returns 56 | `56` | `56` | test/sim/moves/counter.js; data/moves.ts counter.damageCallback |  |
| M40 | PASS | Pain Split 50/200 -> 125/125 | `[125, 125]` | `[125, 125]` | test/sim/moves/painsplit.js |  |
| M41 | PASS | Belly Drum 100 HP, +6 | `[100, 6]` | `[100, 6]` | test/sim/moves/bellydrum.js |  |
| M42 | PASS | Memento | `[0, -2, -2]` | `[0, -2, -2]` | test/sim/moves/memento.js |  |
| M43 | PASS | Fling Iron Ball 59 | `59` | `59` | test/sim/moves/fling.js; data/items.ts ironball.fling |  |
| M44 | FAIL | Stomping Tantrum after a failed Roost: 68 | `35` | `68` | test/sim/moves/stompingtantrum.js | G9 |
| M45 | INVALID | Rage Fist after 3 hits taken: 90 | `0` | `90` | test/sim/moves/ragefist.js | probe bug (Ghost move into a Normal target); re-run as I31, which passes |


### abilities and items (`test/sim/abilities/*`, `test/sim/items/*`)

| id | result | scenario | got | expected (hand-derived) | PS source | note |
|---|---|---|---|---|---|---|
| A1 | PASS | Clear Body blocks Intimidate | `0` | `0` | test/sim/abilities/clearbody.js |  |
| A2 | PASS | Lightning Rod draws Thunderbolt: f immune +1 SpA, g untouched | `[200, 1, 200]` | `[200, 1, 200]` | test/sim/abilities/lightningrod.js |  |
| A3 | PASS | Magic Guard: no poison damage | `200` | `200` | test/sim/abilities/magicguard.js |  |
| A4 | PASS | Sturdy at full HP survives with 1 | `1` | `1` | test/sim/abilities/sturdy.js |  |
| A5 | PASS | Prankster Thunder Wave fails on a Dark type | `0` | `0` | test/sim/abilities/prankster.js |  |
| A6 | PASS | Unaware ignores +2 Atk: 28 | `28` | `28` | test/sim/abilities/unaware.js |  |
| A7 | PASS | Simple: Swords Dance +4 | `4` | `4` | test/sim/abilities/simple.js |  |
| A8 | PASS | Contrary: Swords Dance -2 | `-2` | `-2` | test/sim/abilities/contrary.js |  |
| A9 | PASS | Technician Tackle 60 BP: 42 | `42` | `42` | test/sim/abilities/technician.js |  |
| A10 | PASS | Thick Fat halves Fire: 21 | `21` | `21` | test/sim/abilities/thickfat.js |  |
| A11 | PASS | Flash Fire: immune | `200` | `200` | test/sim/abilities/flashfire.js |  |
| A12 | PASS | Wonder Guard blocks neutral Thunderbolt | `1` | `1` | test/sim/abilities/wonderguard.js |  |
| A13 | PASS | Truant: hits turn 1, loafs turn 2 | `[28, 0]` | `[28, 0]` | test/sim/abilities/truant.js |  |
| A14 | PASS | Imposter lead transforms (types) | `["dragon", "fairy"]` | `["dragon", "fairy"]` | test/sim/abilities/imposter.js |  |
| A16 | PASS | Disguise blocks the hit, 1/8 chip (25), busted form | `[175, "mimikyu-busted"]` | `[175, "mimikyu-busted"]` | test/sim/abilities/disguise.js; data/abilities.ts disguise.onDamage |  |
| A17 | PASS | Stance Change: Aegislash attacks in Blade Forme | `"aegislash-blade"` | `"aegislash-blade"` | test/sim/abilities/stancechange.js |  |
| A18 | PASS | Zen Mode at <=50% at end of turn | `"darmanitan-zen"` | `"darmanitan-zen"` | test/sim/abilities/zenmode.js |  |
| A19 | PASS | Protean: becomes Electric | `["electric"]` | `["electric"]` | test/sim/abilities/protean.js |  |
| A20 | FAIL | Neutralizing Gas: Intimidate does nothing | `-1` | `0` | test/sim/abilities/neutralizinggas.js | G7 |
| A21 | PASS | Mold Breaker EQ hits Levitate: 46 | `46` | `46` | test/sim/abilities/levitate.js / moldbreaker |  |
| A22 | PASS | Multiscale at full HP: 14 | `14` | `14` | test/sim/abilities/multiscale.js |  |
| A23 | PASS | Download: lower Def -> +1 Atk | `[1, 0]` | `[1, 0]` | test/sim/abilities/download.js |  |
| A24 | PASS | Natural Cure cures on switch-out | `0` | `0` | test/sim/abilities/naturalcure.js |  |
| A25 | PASS | Regenerator heals 66 on switch-out | `166` | `166` | data/abilities.ts regenerator.onSwitchOut |  |
| A26 | PASS | Moxie +1 on KO | `1` | `1` | test/sim/abilities/moxie.js |  |
| A27 | PASS | Rough Skin: attacker -25 | `175` | `175` | test/sim/abilities/roughskin.js |  |
| A28 | FAIL | Ice Face blocks physical, becomes Noice | `[200, "eiscue-ice-noice"]` | `[200, "eiscue-noice"]` | test/sim/abilities/iceface.js | G13 |
| A30 | PASS | Speed Boost +1 at end of turn | `1` | `1` | data/abilities.ts speedboost.onResidual |  |
| A31 | PASS | Poison Heal +25 | `125` | `125` | data/abilities.ts poisonheal.onDamage |  |
| A33 | PASS | Defiant vs Intimidate: net +1 | `1` | `1` | test/sim/abilities/defiant.js |  |
| A34 | PASS | Parental Bond: 28 + 9 | `35` | `37` | test/sim/abilities/parentalbond.js | 35 (PS modifyDamage bondModifier 0.25 on baseDamage: modify(19,0.25)=5, STAB 7; 28+7) |
| A35 | PASS | Cursed Body asks a 30% roll | `false` | `true` | test/sim/abilities/cursedbody.js | roll key chance_on_damage_taken_effect_f recorded |
| I1 | PASS | Choice Band Tackle: 42 | `42` | `42` | test/sim/items/choiceitem.js |  |
| I2 | PASS | Life Orb: 36 dealt, 20 recoil | `[36, 180]` | `[36, 180]` | test/sim/items/lifeorb.js |  |
| I3 | PASS | Leftovers +12 | `112` | `112` | test/sim/items/leftovers.js |  |
| I4 | PASS | Focus Sash survives at 1 | `1` | `1` | test/sim/items/focussash.js |  |
| I5 | PASS | Rocky Helmet: attacker -33 | `167` | `167` | test/sim/items/rockyhelmet.js |  |
| I6 | PASS | Weakness Policy +2/+2 on a super-effective hit (108) | `[108, 2, 2]` | `[108, 2, 2]` | test/sim/items/weaknesspolicy.js |  |
| I7 | PASS | Assault Vest greys out status moves | `true` | `true` | test/sim/items/assaultvest.js |  |
| I8 | PASS | Eviolite on an NFE: 19 | `19` | `19` | test/sim/items/eviolite.js |  |
| I9 | PASS | Heavy-Duty Boots: no rocks | `200` | `200` | test/sim/items/heavydutyboots.js |  |
| I10 | PASS | Sitrus at <=50%: 110-28+50 = 132 | `132` | `132` | test/sim/items/sitrusberry.js |  |
| I11 | PASS | Lum Berry cures paralysis | `[0, true]` | `[0, true]` | test/sim/items/lumberry.js |  |
| I12 | PASS | Red Card drags the attacker out | `["b", "f"]` | `["b", "f"]` | test/sim/items/redcard.js |  |
| I13 | FAIL | White Herb restores Close Combat drops | `[-1, -1]` | `[0, 0]` | test/sim/items/whiteherb.js | G8 |
| I14 | PASS | Air Balloon: Ground immune | `200` | `200` | data/items.ts airballoon |  |
| I16 | PASS | Custap at 20%: f moves first and eats it | `"f"` | `"f"` | test/sim/items/custapberry.js |  |
| I17 | PASS | Shell Bell heals floor(28/8)=3 | `103` | `103` | test/sim/items/shellbell.js |  |
| I18 | PASS | Black Sludge on a non-Poison: -25 | `175` | `175` | data/items.ts blacksludge |  |
| I19 | PASS | Toxic Orb badly poisons at end of turn | `true` | `true` | data/items.ts toxicorb |  |
| I20 | PASS | Expert Belt on SE: 129 | `130` | `129` | data/items.ts expertbelt | 130 (PS modify rounds 129.6 up) |
| I23 | PASS | Kee Berry +1 Def after a physical hit | `1` | `1` | test/sim/items/keeberry.js |  |
| I24 | PASS | Throat Spray +1 SpA after a sound move | `1` | `1` | data/items.ts throatspray |  |
| I26 | PASS | Protective Pads: no Rocky Helmet | `200` | `200` | test/sim/items/protectivepads.js |  |
| I27 | PASS | Safety Goggles block Spore | `0` | `0` | test/sim/items/safetygoggles.js |  |
| I28 | PASS | Mirror Herb copies a foe's +2 Atk | `2` | `2` | test/sim/items/mirrorherb.js |  |
| I29 | PASS | Adrenaline Orb: +1 Spe on Intimidate | `[-1, 1]` | `[-1, 1]` | test/sim/items/adrenalineorb.js |  |
| I30 | FAIL | Recover at full HP fails (PS heal at maxhp -> fail) | `false` | `true` | sim/battle-actions.ts:1190-1195; test/sim/moves/roost.js:13 | G9 |
| I31 | PASS | Rage Fist after 3 hits taken: 180 | `180` | `180` | test/sim/moves/ragefist.js |  |


### misc (`test/sim/misc/*` and remaining moves)

| id | result | scenario | got | expected (hand-derived) | PS source | note |
|---|---|---|---|---|---|---|
| Q1 | PASS | Quick Guard blocks Quick Attack | `200` | `200` | data/moves.ts quickguard |  |
| Q2 | PASS | Wide Guard blocks Rock Slide on both foes (Wide Guard +3 priority) | `[200, 200]` | `[200, 200]` | data/moves.ts wideguard |  |
| Q3 | PASS | Mega Banette Prankster applies the turn it Mega Evolves (moves first) | `"a"` | `"a"` | test/sim/misc/turn-order.js:13 |  |
| Q4 | PASS | Sandstorm on its final turn ends before chip | `[200, 200]` | `[200, 200]` | test/sim/misc/weather.js:57 |  |
| Q5 | PASS | Crit ignores -2 Atk and +2 Def: 42 | `42` | `42` | sim/battle-actions.ts getDamage crit; test/sim/misc/critical.js |  |
| Q6 | PASS | Toxic 12 then 25 | `[12, 24]` | `[12, 25]` | test/sim/misc/statuses.js:185 | 12 then 24 (PS tox: clampIntRange(maxhp/16) floors to 12, x2) |
| Q7 | SUPERSEDED | Toxic counter resets after switching: back in, 12 again | `24` | `12` | test/sim/misc/statuses.js:198 | fixture skipped the entry step; re-run as Q7b |
| Q8 | PASS | Burn halves physical (14) and chips 12 | `[14, 188]` | `[14, 188]` | test/sim/misc/statuses.js:13,23 |  |
| Q9 | PASS | Double-Edge 81, recoil round(81/3)=27 | `[81, 173]` | `[81, 173]` | test/sim/misc/recoil.js |  |
| Q10 | PASS | OHKO fails vs a higher level | `200` | `200` | test/sim/misc/ohko.js |  |
| Q11 | PASS | Fire move thaws the target, which then acts | `[0, true]` | `[0, true]` | data/conditions.ts frz.onDamagingHit |  |
| Q12 | SUPERSEDED | Magic Room: no Leftovers | `112` | `100` | test/sim/moves/magicroom.js | fixture guessed the room field; re-run as Q12b |
| Q13 | PASS | Sleeping foe does not act | `200` | `200` | data/conditions.ts slp.onBeforeMove |  |
| Q14 | PASS | Paralysis halves Speed after other modifiers (base 15 -> 7 < base 10 -> 15): a first | `"a"` | `"a"` | test/sim/misc/statuses.js:86,99 |  |
| Q15 | FAIL | Thunder Wave fails on Ground | `1` | `0` | test/sim/moves/thunderwave.js | G3 |
| Q16 | PASS | Fire types cannot be burned | `0` | `0` | data/conditions.ts / typechart burn immunity |  |
| Q17 | PASS | Normal vs Ghost: no effect | `200` | `200` | typechart |  |
| Q18 | PASS | Emergency Exit below half queues a switch | `true` | `true` | test/sim/abilities/emergencyexit.js |  |
| Q19 | PASS | Surf hits the ally too, all at 0.75 (41 -> 30) | `[169, 169, 169]` | `[170, 170, 170]` | sim/battle-actions.ts:1720 spread | 169 each (modify(41,0.75)=31) |
| Q20 | PASS | Endure survives at 1 HP | `1` | `1` | data/moves.ts endure.condition.onDamage |  |
| Q21 | FAIL | Sleep Talk calls one of the user's other moves (Tackle 28) | `0` | `28` | data/moves.ts sleeptalk.onHit | K (Sleep Talk) |
| Q7b | PASS | Toxic counter resets on switch: back in (entry runs), first tick 12 | `[1, 12]` | `[null, 12]` | test/sim/misc/statuses.js:198; conditions.ts tox.onSwitchIn | turns_active stays on the benched copy but entry resets it: 12 |
| Q12b | FAIL | Magic Room used this turn: Leftovers does nothing at its end | `112` | `100` | test/sim/moves/magicroom.js | G14 |


## Appendix B: regression sample (earlier FIXED findings; cite = the audit file / section)

| id | result | scenario | got | expected (hand-derived) | PS source | note |
|---|---|---|---|---|---|---|
| R1 | FAIL | Mimikyu (PokéAPI slug mimikyu-disguised): Disguise busts -> mimikyu-busted, 25 chip | `[175, "mimikyu-disguised-busted"]` | `[175, "mimikyu-busted"]` | abilities-a-l.md disguise; PS disguise.onDamage | G13 |
| R2 | FAIL | Eiscue: Ice Face -> eiscue-noice | `[200, "eiscue-ice-noice"]` | `[200, "eiscue-noice"]` | abilities-a-l.md ice-face; PS iceface.onDamage | G13 |
| R3 | PASS | Galarian Darmanitan Zen Mode -> darmanitan-galar-zen | `"darmanitan-galar-zen"` | `"darmanitan-galar-zen"` | abilities-m-z.md zen-mode |  |
| R4 | PASS | Minior Meteor: status-immune; <=50% -> minior-red | `[0, "minior-red"]` | `[0, "minior-red"]` | abilities-m-z.md shields-down |  |
| R5 | PASS | Wishiwashi L50 enters School form | `"wishiwashi-school"` | `"wishiwashi-school"` | abilities-m-z.md schooling |  |
| R6 | PASS | Morpeko Hunger Switch -> morpeko-hangry at end of turn | `"morpeko-hangry"` | `"morpeko-hangry"` | abilities-a-l.md hunger-switch |  |
| R7 | PASS | Palafin switching out becomes palafin-hero | `"palafin-hero"` | `"palafin-hero"` | abilities-m-z.md zero-to-hero |  |
| R8 | PASS | Aegislash Blade using King's Shield -> aegislash-shield | `"aegislash-shield"` | `"aegislash-shield"` | PS stancechange.onModifyMove |  |
| R9 | PASS | Castform in rain -> castform-rainy (Water) | `["castform-rainy", ["water"]]` | `["castform-rainy", ["water"]]` | abilities-a-l.md forecast |  |
| R10 | PASS | Relic Song -> meloetta-pirouette | `"meloetta-pirouette"` | `"meloetta-pirouette"` | moves.md relic-song; PS relicsong.onHit |  |
| R11 | PASS | Battle Bond (Gen 9): +1 Atk/SpA/Spe on KO | `[1, 1, 1]` | `[1, 1, 1]` | abilities-a-l.md battle-bond |  |
| R12 | PASS | Cramorant Surf above half HP -> cramorant-gulping | `"cramorant-gulping"` | `"cramorant-gulping"` | abilities-a-l.md gulp-missile |  |
| R13 | PASS | Power Construct at <=50% -> zygarde-complete | `"zygarde-complete"` | `"zygarde-complete"` | abilities-m-z.md power-construct |  |
| R15 | PASS | Thick Club on Alolan Marowak: 37 | `37` | `37` | items-status-field.md thick-club |  |
| R16 | PASS | Adamant Orb: Dialga 69, other Dragon 58 | `[69, 58]` | `[69, 58]` | items-status-field.md adamant-orb |  |
| R17 | PASS | Metal Powder on untransformed Ditto: 15 | `15` | `15` | items-status-field.md metal-powder |  |
| R18 | PASS | Metal Powder on transformed Ditto: no boost (28) | `28` | `28` | items-status-field.md metal-powder (!pokemon.transformed) |  |
| R20 | PASS | Imposter copies stat stages and moves at 5 PP | `[2, 5]` | `[2, 5]` | abilities-a-l.md imposter |  |
| R21 | PASS | Transform: copied moves at 5 PP | `5` | `5` | moves.md transform; PS transformInto |  |
| R22 | PASS | Trace copies Levitate | `"levitate"` | `"levitate"` | abilities-m-z.md trace |  |
| R23 | PASS | Illusion is up at entry, then broken by a damaging hit (log mentions illusion) | `true` | `true` | abilities-a-l.md illusion |  |
| R24 | PASS | Skill Swap trades abilities | `["intimidate", "levitate"]` | `["intimidate", "levitate"]` | PS skillswap.onHit |  |
| R25 | PASS | Mega Charizard Y: Drought sets Sun the turn it Mega Evolves | `["charizard-mega-y", "Sunshine"]` | `["charizard-mega-y", "Sun"]` | SHOWDOWN_REFERENCE Special transformations | weather is stored as "Sunshine" (the engine name for sun; Flamethrower 61 = 41 x 1.5) |
| R26 | PASS | Mega Kangaskhan hits twice the turn it Mega Evolves (Parental Bond) | `["kangaskhan-mega", 3]` | `["kangaskhan-mega", 2]` | abilities-m-z.md parental-bond | two hits on f (34 + 9); the third log line was Splash |
| R27 | PASS | Primal Kyogre on entry: heavy rain, Fire move fails | `["kyogre-primal", 200]` | `["kyogre-primal", 200]` | SHOWDOWN_REFERENCE Primal Reversion |  |
| R28 | PASS | Primal Groudon: desolate land, Water fails | `["groudon-primal", 200]` | `["groudon-primal", 200]` | SHOWDOWN_REFERENCE Primal Reversion |  |
| R29 | PASS | Zacian + Rusted Sword: crowned on entry, Intrepid Sword +1 | `["zacian-crowned", 1]` | `["zacian-crowned", 1]` | SHOWDOWN_REFERENCE held-item forms |  |
| R30 | PASS | King's Rock (slug kings-rock) asks a flinch roll on Tackle | `true` | `true` | items-status-field.md kings-rock |  |
| R31 | PASS | Shadow Tag (multi-word id) traps | `["a", "f"]` | `["a", "f"]` | abilities-m-z.md shadow-tag |  |
| R32 | PASS | Sand Stream sets Sandstorm | `"Sandstorm"` | `"Sandstorm"` | abilities-m-z.md sand-stream |  |
| R33 | PASS | Electric Surge sets Electric Terrain | `"Electric"` | `"Electric"` | abilities-a-l.md electric-surge |  |
| R34 | PASS | Choice Scarf (multi-word) locks: Growl greyed | `"Locked"` | `"Locked"` | items-status-field.md choice |  |
| R35 | PASS | Klutz + Life Orb: no boost, no recoil | `[28, 200]` | `[28, 200]` | abilities-a-l.md klutz |  |
| R36 | PASS | Sticky Hold keeps the item | `"leftovers"` | `"leftovers"` | abilities-m-z.md sticky-hold |  |
| R37 | PASS | Unnerve stops Sitrus | `82` | `82` | abilities-m-z.md unnerve |  |
| R38 | PASS | Booster Energy starts Protosynthesis on entry | `true` | `true` | abilities-m-z.md protosynthesis |  |
| R39 | PASS | Campaign override of Leftovers (no rules) -> no heal; removed -> official heal | `[100, 112]` | `[100, 112]` | TARGET Decision: overlay over official |  |
| R40 | PASS | Homebrew multi-word ability (hb- id) with block_intimidate blocks Intimidate | `0` | `0` | GAPS A1/A2; IDS_PLAN |  |
| R41 | PASS | Homebrew multi-word held item doubles Fire power: 37 | `37` | `37` | GAPS A1 (multi-word homebrew items) |  |

## Appendix C: turn-flow probes (§1)

| id | scenario | got | PS |
|---|---|---|---|
| T1 | a (fast) U-turn, f Tackle at a; bench b | a 172, b 200, phase REPLACEMENT at turn end | b in at once, takes 28 → G1 |
| F2 | doubles: a, b Tackle f (Eject Button), bench h | f 144, Eject queued for turn end | f out after a's hit; h takes b's → G1 |
| F4 | Baton Pass (+2 Atk), foe Tackle at a | a takes 28; pass at turn end | replacement in with +2 before the Tackle → G1 |
| T2 / T17 | equal Speed, order by list position | no roll; first listed goes first | random tie → G5 |
| T3 / T3b | Trick Room: slower first; Quick Attack still first | ✓ | ✓ |
| F3 | Quick Claw | roll `movesFirst_a` 20% | ✓ |
| T4 | 0-PP move | code: `movePreparation.ts:30-34` runs it (the probe's PP fixture was wrong; source only) | Struggle / can't select → G6 |
| T5 / T11 | Hyper Beam recharge | `must_recharge`; turn 2 skipped | ✓ |
| T11 | Solar Beam turn 2 with Tackle queued | Tackle runs; charge stays | Solar Beam forced → G2 |
| R3 | Fly turn 2 with Tackle queued | invulnerable on turns 2 and 3 | Fly forced, then hittable → G2 |
| T11 | Outrage turn 2 with Tackle queued | locked into Outrage | ✓ |
| T6 | Earthquake in doubles | 34 to ally and both foes | modify(46,0.75)=34 ✓ |
| T6b | Rock Slide with one foe protected | 26 to the other | spreadHit from the initial targets ✓ |
| T14 / T14b | Earthquake with a Levitate ally / in singles | 34 / 46 | ✓ |
| T7 | Follow Me | f takes the Tackle aimed at g | ✓ |
| T8 | target KO'd before it moves | doesn't act; replacement queued | ✓ |
| T10 | Explosion double KO | both in the queue (a, f) | ✓ |
| T12 | doubles: f KO'd by a, b's Tackle at f | retargets g | ✓ |
| T13 | Helping Hand | 42 (60 BP) | ✓ |
| T15 | Roar | g dragged in at once | ✓ |
| T16 | Intimidate replacement after a KO | foe Atk unchanged at turn end | switch-in at end of turn → G10 |
| F1 | Mega Charizard Y + foe switches in Drizzle | Rain | Sun → G11 |
| F5 | two Intimidate leads | faster first | ✓ |
| R1 | ten residual effects on one Pokémon | PS order (see §1) | ✓ |
| R2 | poison + Leftovers on both sides | faster side first within each slot | ✓ |
