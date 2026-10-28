# Pokémon Showdown as the mechanics reference

Pokémon Showdown (PS) is the reference for battle mechanics. Its simulator is the most complete and most tested implementation of the official games' rules. We don't run it, because our engine is data-driven, table-rolled and homebrew-first. We check our behaviour against it instead of trusting memory, an AI, or a wiki summary.

## Where it is

```bash
# One-time setup on a new machine (MIT licensed; kept OUTSIDE this repo, so it is never committed)
mkdir -p ~/Projects/reference
git clone --depth 1 https://github.com/smogon/pokemon-showdown.git ~/Projects/reference/pokemon-showdown

# Refresh occasionally
git -C ~/Projects/reference/pokemon-showdown pull --depth 1
```

## Data source rule (Kendon, Oct 2026)

- **PokéAPI is the foundation for all Pokémon information.** That covers species, forms (Megas, regional and battle forms), base stats, types, abilities, weight, height, sprites, moves (type, power, accuracy, PP, priority, damage class), items and learnsets.
- **Showdown fills only what PokéAPI is missing.** That covers:
  - move flags (contact, sound, punch...);
  - crit stages, drain, recoil and hit counts where PokéAPI's meta lacks them;
  - secondary effects and handlers;
  - breakable abilities;
  - Fling data;
  - Mega Stone mapping;
  - species tags PokéAPI has no field for (Ultra Beast, Paradox);
  - behaviour (how a mechanic works).
- **In code,** read the PokéAPI value first and fall back to PS: `pokeApiValue ?? psValue`, never the reverse. When both have a value and they disagree, PokéAPI wins. `npm run check:ps-data` lists the disagreements so they can be checked.
- **Showdown is still the reference for how a mechanic behaves.** It is not the source of data PokéAPI already has.

## Generated move data (`src/engine/data/psMoves.json`)

Official move mechanics come from PS, not from memory or PokéAPI. `npm run build:ps-data` (optionally `-- <path to the PS clone>`) imports PS `data/moves.ts` with Node's built-in TypeScript stripping (Node 22.6+, no dependency) and writes `src/engine/data/psMoves.json`: per PS id, only the mechanics fields (priority, flags, critRatio, willCrit, multihit, recoil, drain, heal, target, status, volatileStatus, boosts, self, selfBoost, secondaries, ignoreImmunity, breaksProtect, ohko...). Handler functions are dropped. CAP/LGPE/Custom/Future/Unobtainable/Gigantamax and Z/Max moves are skipped; Past moves are kept. The JSON is committed, so the app never needs the clone. Re-run it after `git pull` in the clone and commit the diff.

- `src/engine/psMoves.ts`: `toPsId` (our 'close-combat' / "King's Shield" -> PS 'closecombat'), `getPsMove`, `withShowdownData` (fills an official move's flags, crit ratio and the `ps` effect fields from PS, and its priority only when the loaded PokéAPI move has none; homebrew moves, `custom: true`, keep their own).
- The same script writes `src/engine/data/psAbilities.json`: the PS `flags.breakable` ability ids. `isBreakableAbility` / `isAbilityBypassedFor` (CombatantProperties.ts) use it, so Mold Breaker, Teravolt and Turboblaze ignore exactly those (a homebrew ability counts as breakable unless it says `mold_breaker_immune`).
- Status names compare only through `statusId` / `statusMatches` (rules/ruleHelpers.ts): every spelling maps to the PS condition id, and expecting poison also matches bad poison (PS `status === 'psn' || status === 'tox'`).
- `npm run check:ps-data` cross-checks PS against PokéAPI (moves: type, power, accuracy, PP, priority, crit stage, drain/recoil, hit count, target; the battle-only forms in psPokedex.json: stats, types, ability, weight; the engine's type chart) and prints every disagreement. It caches PokéAPI under `$TMPDIR/pokeapi-moves` and `$TMPDIR/pokeapi-forms`. Two independent sources agreeing is the hallucination guard; where they disagree, PokéAPI's value is the one the app uses (Data source rule; the per-field table is `DOCS/DATA_SOURCES.md`).

The same script writes `src/engine/data/psItems.json`: per PS item id, `fling` (basePower, status / volatileStatus; the sim/dex-items.ts defaults for Berries, Plates, Drives, Mega Stones and Memories) and `isBerry`; read through `getPsItem` (psMoves.ts).

The same script writes `src/engine/data/psPokedex.json`: every species' `weightkg` (also by National Dex number for the base form), the battle-only forms of the special transformations (Megas, Primals, Ultra Necrozma, Ogerpon / Terapagos forms: stats, types, ability, weight; only the fallback for what PokéAPI's form lacks) and the transformations themselves (PS items.ts `megaStone` / `isPrimalOrb`, the Mega form's `requiredMove`, battle-actions.ts `canUltraBurst`, `terastallize` for Ogerpon / Terapagos) and `nfe` (the species that can still evolve, PS sim/dex-species.ts species.nfe, for Eviolite; a homebrew instance gets `nfe: true` when its species lists an evolution). psItems.json also carries `megaStone` and `takeLocked` (PS onTakeItem). Read through `engine/pokedex.ts` and `engine/transformations.ts`.

## Special transformations (Kendon, Oct 2026)

- **Mega Evolution:** a toggle on the FIGHT action (`transform: true` on the queued action). Needs the Pokémon's own Mega Stone (or Dragon Ascent for Rayquaza) and a Key Stone in the trainer's inventory (`has_key_stone`, from buildCombatants); one per trainer per battle (`session.transformations_used`). It happens before any move (PS megaEvo order 104), and the turn order uses the Mega form's Speed (gen 8+). Stats, types, ability, weight and sprite come from PokéAPI's form (`pokemon/charizard-mega-x`, prefetched into `form_stats` by DMBattlePage through `utils/pokeApi/forms.ts`), each field falling back to psPokedex.json only where PokéAPI has none; the new ability starts at once. It lasts the battle; launchResetUpdates restores the base form.
- **Primal Reversion** is automatic on switch-in, after the switch-in abilities (PS onSwitchInPriority -1).
- **Held-item forms** (transformation kind `item`): Zacian / Zamazenta holding the Rusted Sword / Shield are Crowned from their first switch-in, before the ability starts (PS builds the Crowned species at team creation), and Iron Head becomes Behemoth Blade / Bash (the form's `moves`, undone with the form at the next launch).
- **Signature transformations** are the only Tera / Z pieces: Ultra Burst (Dusk Mane / Dawn Wings Necrozma + Ultranecrozium Z), Ogerpon's and Terapagos's Terastallization. Each is a once-per-battle (per trainer) toggle offered only to that species. There is no general Tera type, Tera button, Z-Move or Dynamax.
- A homebrew species defines its own (`transformations` on the species: kind mega / signature / primal, label, item, move, into), with the target form being another homebrew species.

## Damage modifiers: owner and step

A `multiply_damage` rule (ability, item, homebrew) says **whose** it is and **where** it applies, like a PS handler name:
- the passive (or on_damage_calculation) event's `owner`: `Attacker` (PS onBasePower / onModifyAtk / onModifyDamage), `Target` (onSourceBasePower / onSourceModifyAtk / onSourceModifyDamage / onModifyDef), `Attacker Side` / `Target Side` (onAlly*, the holder included) or `Any` (onAny*). Without one, rules testing check_is_target / check_attacker_is_enemy are the target's, check_attacker_is_ally the attacker side's, check_target_is_ally the target side's, on_damage_calculation the target's, and anything else the attacker's.
- the action's `step`: `Base Power`, `Attack`, `Defense` or `Damage` (default). `multiply_base_power` is always Base Power. Multipliers may be fractions (`5324/4096`).
`getDamageModifiers` (CombatantProperties.ts) gathers them per step; Mold Breaker skips the defending side's breakable abilities.

## Rules

1. **Look it up before you implement it.** Before you add or change any mechanic (an ability, move, item, status, weather, terrain, or a damage, accuracy or speed rule), find its PS implementation and read it.
2. **Cite it.** Commit messages and test descriptions for mechanics name the PS source, e.g. `PS data/abilities.ts staticability` or `PS sim/battle-actions.ts modifyDamage`. If PS doesn't cover something (homebrew-only), say so.
3. **Match the edge cases, not just the headline.** PS encodes the niche parts: the order modifiers apply in, rounding, which side an effect triggers for, interactions (Mold Breaker, Magic Guard, Sheer Force, Klutz, Neutralizing Gas), and what happens when the target faints mid-effect. Check every `onX` handler on the entry, not only the obvious one.
4. **Targeting is current generation.** The base `data/*.ts` files are Gen 9. `data/mods/genN/` holds older-generation differences. Use the base files unless a mechanic is explicitly for an older gen.
5. **Translate randomness into table rolls.** Where PS calls `this.random(...)`, `this.randomChance(...)` or `this.sample(...)`, our engine asks the DM via `rollFor` (exact % / pick list / number). Never copy the RNG.
6. **Translate structure, never copy it.** PS's event handlers (`onBasePower`, `onModifyDamage`, `onDamagingHit`...) map onto our rule events, conditions, actions and dynamic properties. Implement through those, so homebrew can do the same thing.
7. **Where we deliberately differ, document it here.** If we choose a tabletop-friendly divergence, add a line below so nobody "fixes" it back.

## Where things live in PS

| Topic | File |
|---|---|
| Damage formula, modifier order, rounding | `sim/battle-actions.ts`: `getDamage`, `modifyDamage` (weather, crit, random, STAB, type, burn, final modifiers, in that order) |
| Damage roll (85–100) | `sim/battle.ts` `randomizer` |
| Confusion self-hit | `sim/battle-actions.ts` `getConfusionDamage`; `data/conditions.ts` `confusion` |
| Rounding helpers | `sim/battle.ts` `modify`, `chainModify`, `finalModify`; `sim/dex.ts` `trunc` |
| Accuracy, crit, hit flow | `sim/battle-actions.ts` `hitStepAccuracy`, `getDamage` (crit ratio table) |
| Speed and turn order | `sim/battle.ts` `comparePriority`, `getActionSpeed`; `sim/pokemon.ts` `getStat`, `getActionSpeed` |
| Abilities | `data/abilities.ts` |
| Moves (incl. terrain and pseudo-weather conditions defined on the move) | `data/moves.ts` |
| Items | `data/items.ts` |
| Statuses, weather, volatiles | `data/conditions.ts` |
| Type chart | `data/typechart.ts` |
| Forms | `data/pokedex.ts` (`formeOrder`, `otherFormes`), `data/FORMES.md` |
| Event order and residual (end-of-turn) order | `sim/battle.ts` `runEvent`, `fieldEvent('Residual')`; each handler's `onResidualOrder` (ours: `src/engine/data/residualOrder.ts`, or a rule's `residual_order`) |
| Status / volatile lengths | `data/conditions.ts` (slp, confusion, partiallytrapped, stall...) and each move's `condition.duration` (ours: `StatusDurations` in `src/engine/data/statuses.ts`) |
| Older-gen differences | `data/mods/gen1` … `data/mods/gen8` |

## Deliberate differences from PS

- **Rolls:** every chance event is rolled by the table and entered by the DM (PROJECT_STANDARDS §1).
- **Catching:** uses the d20 DC + modifier system (`src/utils/catchFormula.ts`), not the official capture formula. This is Kendon's choice for the tabletop. A ball's multiplier / auto-catch is item data (`on_catch_attempt` rules, `engine/catching.ts`); PS has no catching, so those numbers are the app's own.
- **Multi-hit moves split their hits like D&D's Magic Missile.** This is Kendon's decision. It applies to every multi-hit move: 2–5 hit moves, fixed-count moves (Double Kick, Triple Kick, Dragon Darts, Population Bomb...), and Skill Link / Loaded Dice counts.
  - The hit count is still decided the PS way (the DM rolls 2–5 with 35/35/15/15 shown, or the fixed count, plus Skill Link and Loaded Dice).
  - The attacker then distributes the hits across any targets the move could legally hit. With 3 hits that means 3 on one target, 2 + 1, or 1 + 1 + 1, and the same idea scales to any count. The default is everything on the chosen target, which is the base-game behaviour.
  - Each hit resolves on its own target with its own crit and damage roll. Accuracy follows PS: once per target, or per hit for moves PS checks per hit (Triple Kick, Triple Axel, Population Bomb).
  - Hits allocated to a target that faints earlier in the sequence fizzle, just as the base game ends the sequence.
  - Per-move effects (Life Orb, Shell Bell, recoil and so on) still run once per move.
  - How it is built: the queued FIGHT action carries `hitAllocation` ({targetId: hits}); the DM targeting banner and the trainer battle panel show a − / + counter per legal target ("N of M hits assigned"), and Queue stays disabled until all M are assigned. For a rolled count M is the most it can roll; if fewer land, the last target loses hits first, and the DM can re-split in the turn preview once the count is answered (dmOverrides `hitAllocation_<actor>_<Move>`; Execute waits until it sums). Engine: `rollHitTargets` / `fitHitAllocation` (engine/battleSetup.ts); split hits are not spread hits (no 0.75).
- **Bag items** (Potion, Antidote, Revive, X items, Ether...): PS has no bag items, so the games are the reference (Gen 7+ values, Bulbapedia). Each item's effect is its own data, `on_bag_use` rules in `data/items.ts` (homebrew items the same way); `engine/bagItems.ts` runs them on the Pokémon picked from the trainer's party. Using one takes the user's turn and resolves in the switch / item bracket, before moves. An item that would change nothing isn't used up; a fainted Pokémon only takes reviving items. The DM's Execute takes each used item off the trainer's inventory (`spendBagItems`). Ether / Max Ether restore the first move at 0 PP, else the first below its max: the trainer doesn't pick the move yet.
- **Free-roaming targeting, no adjacency (Kendon, 2026-10-24).** Battles can be any size (e.g. 6 players each send one Pokémon against one trainer's 6: a 6v6), and any Pokémon can target any Pokémon. Range comes from the DM reading the real table map, not from the app. So the app has no slot positions or adjacency (PS skips the far slot for `normal` / `allAdjacentFoes` / `allAdjacent`, test/sim/misc/target-resolution.js:93). For spread moves, the DM picks which Pokémon are in range; it defaults to all legal targets. The 0.75 spread modifier applies when more than one target is hit, as in PS (BATTLE.md G16). The DM unticks out-of-range targets in Resolve round (one chip per legal target; dmOverrides `spreadTargets_<user>_<Move>`, read by planTurnActions).
- **Homebrew moves saved before move flags existed** load as Protect-able, and contact if physical (the engine's old behaviour). New homebrew moves default to contact + protect; the DM ticks flags in Move Forge.

## Known gaps (not deliberate; fix when touched)

- **Modifier order within a step:** each step (base power, attack, defense, final damage) chains its modifiers with PS `chainModify` rounding and applies them once, but in data order (attacker's, then target's, then the field's), not by PS handler priority (`onBasePowerPriority`...). With three or more modifiers in one step the result can rarely differ by 1 HP.
- **DM-typed damage** (`expectedDamage_*`) is final damage: no crit or roll is applied to it.
- **Effect Spore** rolls three separate 10% statuses; PS rolls once (11% sleep, 10% paralysis, 9% poison) and skips powder-immune attackers.
- **King's Rock / Razor Fang** aren't treated as secondaries (Shield Dust, Serene Grace) and don't skip moves that already flinch. (Life Orb and Shell Bell now run once per move on `on_after_move`, PS onAfterMoveSecondarySelf.)
- **Shiny Pokémon are easier to catch (Kendon, 2026-10-24):** the catch DC gets the ×3 shiny bonus on purpose, because shinies are rare and finding one should pay off. In the games, shininess doesn't affect catching (OUTSIDE.md 5.5).
- **Spread moves blocked by Dazzling / Queenly Majesty / Armor Tail** are blocked per target; PS fails the whole move.
- **Disguise** doesn't block confusion self-hits (PS: it does, the self-hit is a Move-type effect).
- **Lightning Rod / Storm Drain redirection:** with several holders the first active one wins, not PS speed order. (The turn preview is a dry run of the resolver, so it shows the redirected target and Levitate's immunity.)
- **Pastel Veil** cures poisoned allies at turn start, not the instant an ally switches in (PS onAnySwitchIn).
- **Side conditions** (`field_effects.<side>SideConditions`, data/fields.ts SideConditionMechanics): Tailwind, Reflect, Light Screen, Aurora Veil, Safeguard, Mist (official moves get them from PS `sideCondition`). An ally's Infiltrator still gets through Safeguard / Mist (PS: only a foe's). Wide Guard / Quick Guard / Crafty Shield are one-turn side conditions read by the executor (`protect_side`); they don't add to the user's stall counter and don't fail when the user moves last (PS onTry `queue.willAct()`). Mat Block is one too (first turn out only). Lucky Chant and the Pledges aren't modelled.
- **Dragon Cheer** reads the holder's types live (PS stores `hasDragonType` when it starts). **Healer** cures every ally with a status on one 30% roll (PS rolls per adjacent ally; the same in doubles).
- **Turn order ties:** tied actions in the queue (same order, priority and Speed) are a table roll, `speedTie_<id>_<id>` (PS sim/battle.ts speedSort), reused by the gen 8+ re-sort after each action. Simultaneous switch-ins at the start of a turn still enter in list order (PS speedSort at random).
- **Residual ties:** effects in the same residual slot at equal Speed run in data order; PS breaks speed ties at random.
- **Protosynthesis / Quark Drive** read the best stat live (stat stages included, like PS getBestStat(false, true)); PS fixes it when the boost starts, so a later boost can move it here. Booster Energy activates on entry and at turn start (PS onUpdate: any time).
- **Mold Breaker vs stat drops** skips the target's whole stat-drop check when its ability is breakable, items included (Clear Amulet should still block).
- **Moves with no handler** (`node scripts/list-unhandled-moves.mjs`): only the Past moves Sky Drop, Bide, Pursuit and Powder (out of Gen 9 play; their MoveMechanics entries are empty stubs).
- **Uproar** wakes the sleepers only when it connects (the move's on_try_hit runs after the accuracy check); PS onTryHit runs before accuracy and type immunity, so a miss or a Ghost target still wakes them. Throat Chop doesn't end the uproar early (PS uproar.condition.onResidual), and the locked turns aim at the first foe standing (PS randomNormal: a random one).
- **Ally Switch** moves the foes' later moves aimed at either slot, but the two swapped Pokémon's own queued moves keep the targets they picked (PS follows locations for those too).
- **Non-permanent form changes** also get PS updateMaxHp when the new form's base HP differs (applyFormChange); PS only does that for permanent ones (Power Construct, Tera Shift, Megas). No official non-permanent form changes base HP, so only homebrew forms notice.

## PS vs PokéAPI disagreements (`npm run check:ps-data`, Oct 2026)

By the Data source rule the app uses **PokéAPI's value wherever PokéAPI has one**; PS fills the rest. Status of each disagreement:

**Moves (22 of 821):**
- **Take Heart PP**: PS 15, PokéAPI 10. The app uses **10** (fetchMoveData's `pp` / `max_pp`; Mimic copies it at 10, PP restores cap at 10). PS's 15 only fills a saved move with no `max_pp`.
- **Gen 9 meta PokéAPI lacks** (PokéAPI shows 0 / none): crit +1 Aqua Cutter, Esper Wing, Ivy Cudgel, Triple Arrows, always-crit Flower Trick; drain 50% Bitter Blade, Matcha Gotcha; recoil 33% Wave Crash; hits Population Bomb 10, Tachyon Cutter / Twin Beam 2, Triple Dive 3. The app uses **PS's** values (PokéAPI has none, and crit / drain / recoil / hit counts stay PS by Kendon's list).
- **Beat Up hits**: PokéAPI 6, PS sets the count in a handler (the user plus each healthy party member). The app follows **PS's handler** (behaviour).
- **Comeuppance, Ruination power**: PokéAPI 1, PS none. The app loads **PokéAPI's 1**; both are fixed-damage moves (`fixed_damage_move` rules), so the power is never used.
- **Targets** (PokéAPI's `target` picks the targets in the UI, `getTargetOptions`; PS's target only decides side / self behaviour, where PokéAPI's value is coarser):
  - Take Heart: PokéAPI all-allies, PS self. The app uses **PokéAPI's**: in doubles the picker starts with the user and its ally selected, and because its effects are `target: self` per target hit, the user gets +2 Sp. Atk / +2 Sp. Def instead of +1 (traced with resolveTurn, Oct 2026). Needs Kendon's call: PokéAPI's target is wrong for this move.
  - Coaching, Dragon Cheer (PokéAPI user-and-allies / all-allies, PS adjacentAlly), Doodle (PokéAPI selected-pokemon, PS adjacentFoe), Curse (PokéAPI specific-move, PS normal), Matcha Gotcha (PokéAPI selected-pokemon, PS allAdjacentFoes: **the app makes it hit one foe; in the games it hits both**; traced), Revival Blessing (PokéAPI fainting-pokemon, PS self), Tera Starstorm (PokéAPI all-opponents, PS normal: PS makes it spread only for Terapagos-Stellar). Picking follows **PokéAPI**; behaviour checks follow PS.

**Battle-only forms (9 of 106):** every form PokéAPI has agrees on stats, types and weight.
- Heatran / Darkrai / Zygarde / Magearna / Zeraora-Mega: PokéAPI lists no ability, so the app uses **PS's** (Flash Fire, Bad Dreams, Aura Break, Soul Heart, Volt Absorb).
- Ogerpon's four Tera forms are not in PokéAPI: the app uses **PS's** data.

**Type chart:** TypeDictionary.ts matches PokéAPI's damage relations for all 18 types.
