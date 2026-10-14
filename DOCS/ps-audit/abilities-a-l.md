CHECKED: 134 entries (130 present + 4 missing), FINDINGS: 132

# PS parity audit — abilities a–l

Slice: `src/engine/data/abilities.ts` entries whose id starts a–l (lines 4–3848), against PS `data/abilities.ts` (Gen 9). All findings are **by inspection** (read-only; nothing was run). `dragonize` is PS `isNonstandard: "Future"`, so it's skipped.

Abbreviations: `ours: abilities.ts:N` = `src/engine/data/abilities.ts` line N. PS cites are `data/abilities.ts <key>.<handler>` unless another file is named.

## Cross-cutting engine findings (they affect many entries in this slice; listed once here and referenced below)

### X1 on_enter_field never runs for leads or post-faint replacements
- [missing-handler] [high] Switch-in abilities (Intimidate, Download, Frisk, Anticipation, Dauntless Shield, Intrepid Sword, Imposter, Costar, Curious Medicine, Commander, surges/weather setters) only fire on a mid-turn switch or a pivot.
  - ours: `engine/turn/TurnShared.ts:452` handleEntryFieldResolution is called only from `TurnResolver.ts:232` (voluntary switch) and `turn/TurnMoveExecutor.ts:927` (pivot/phaze). `battleSetup.ts:219` resolveReplacement (post-faint send-in) and battle launch never call it; no page/component calls runRules/broadcastBattleEvent.
  - PS: sim/battle.ts runSwitch → `this.runEvent('SwitchIn', ...)` / ability onStart runs for every Pokémon that enters, including leads at turn 0 and replacements; e.g. abilities.ts intimidate.onStart — "for (const target of pokemon.adjacentFoes()) {"
  - fix: call handleEntryFieldResolution (or a shared "enter field" step) at battle launch for the leads and in resolveReplacement for each replacement.
  - FIXED cf44309 (resolvePendingEntries at the start of resolveTurn: leads, faint replacements, deploys; speed-sorted)

### X2 Weather/terrain setters re-set the field every turn; no duration
- [extra-behaviour] [high] Drizzle/Drought/Electric Surge/Grassy Surge/Hadron Engine/Delta Stream/Desolate Land have an `on_turn_start` set_weather/set_terrain rule, so while the holder is in, the weather is re-summoned every turn (it overrides an opponent's newer weather every turn), and nothing ever expires it.
  - ours: abilities.ts:1694–1757 (drizzle/drought), 1933 (electric-surge), 2535 (grassy-surge), 2852 (hadron-engine), 1493/1525 (delta-stream, desolate-land); `TurnResolver.ts:114-118` runs on_turn_start for every active combatant each turn; no weather/terrain turn counter exists in src (grep `weather_turns|terrain_turns` = 0 hits).
  - PS: drizzle.onStart only — "this.field.setWeather('raindance');"; data/conditions.ts raindance — "duration: 5," (8 with Damp Rock); terrains in data/moves.ts electricterrain.condition — "duration: 5,".
  - fix: drop the on_turn_start set_* rules once X1 is fixed; add a 5-turn (item-extendable) weather/terrain counter for non-primal weather.
  - FIXED 0f7329d (on_turn_start re-sets removed; 5/8-turn counters on session.field_effects)

### X3 Official moves carry no flags and no priority
- [missing-handler] [high] `fetchMoveData` builds official moves from PokeAPI, which has no `flags` and whose `priority` is dropped, so every flag check (contact, punch, bite, sound, bullet, slice, dance, pulse…) falls back to moveGroups.json or "physical = contact", and every official move has priority 0.
  - ours: `src/utils/pokeApi.ts:78-91` (returns no `priority`; `flags: data.flags?.map(...) || []` — PokeAPI move JSON has no `flags` key, checked live: keys are accuracy…type, no flags); `rules/RuleEvaluator.ts:590` "contact" fallback = category physical; `CombatantProperties.ts:1150` priority defaults to 0; moveGroups.json has no `punch`, `bite`, `contact`, `dance` groups.
  - PS: data/moves.ts e.g. machpunch — "priority: 1," and "flags: { contact: 1, protect: 1, mirror: 1, punch: 1, metronome: 1 },"
  - fix: ship PS move flags + priority as data (e.g. a generated moveFlags/movePriority JSON keyed by move id) and read them in moveHasFlag / getModifiedMovePriority.
  - Effects in this slice: contact abilities (aftermath, cute-charm, effect-spore, flame-body, gooey, iron-barbs, fluffy) treat every physical move as contact and never non-physical contact moves; iron-fist never triggers; armor-tail/dazzling never trigger; dancer never triggers; bulletproof relies on name heuristics.
  - FIXED 87557c8 (PS flags + priority from src/engine/data/psMoves.json; verified by ShowdownFlagAbilities.test.ts 342ac76)

### X4 Passive damage rules without a holder-scoping condition
- [wrong-scope] [high] The known gap "passive damage multipliers apply from every combatant" turns into concrete wrong-side bugs for these a–l entries, whose rules have no check_is_attacker / check_is_target: aerilate, galvanize (any Normal→ move on the field ×1.2), blaze (any Fire move while the holder is ≤33%, including foes' Fire moves into it), dragons-maw (any Dragon move), dry-skin Fire ×1.25 (also the holder's own Fire moves), filter (holder's own super-effective hits ×0.75), fluffy (holder's own contact moves ×0.5 and own Fire moves ×2). Listed per entry below. The engine behaviour is a known gap; the missing condition in each entry is the data bug.
  - ours: `CombatantProperties.ts:1009-1016` (processes every live combatant's passive multiply_damage).
  - PS: e.g. filter.onSourceModifyDamage — "if (target.getMoveHitData(move).typeMod > 0) {" (handler runs only when the holder is the target).
  - fix: add check_is_attacker (attack boosts) or check_is_target (defensive) to each entry.
  - FIXED 5eec6d6 (getDamageModifiers: PS owner semantics; owner/step data on every entry below)

### X5 check_weather ignores Air Lock / Cloud Nine
- [missing-handler] [med] Air Lock/Cloud Nine suppression is applied to damage and to weather end-of-turn rules only; every ability condition `check_weather` reads the raw field weather.
  - ours: `rules/RuleEvaluator.ts:373-377` (check_weather reads battleEngine/session weather, no suppression check); suppression only in `DamageCalculator.ts:255` and `TurnResolver.ts:260-261`. Affects chlorophyll, dry-skin (turn end), flower-gift, forecast, ice-face, hydration/leaf-guard/ice-body once implemented.
  - PS: air lock — "suppressWeather: true,"; sim/pokemon.ts effectiveWeather() returns '' when `this.battle.field.suppressingWeather()`; chlorophyll.onModifySpe — "if (['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) {"
  - fix: make check_weather use the same effective-weather helper as DamageCalculator (`effectiveWeather`).
  - FIXED 90d59d6

### X6 Stat-drop immunities also block self-inflicted drops
- [wrong-scope] [med] applyRuleResult runs evaluateStatStageReduction for every negative change, including ones the Pokémon causes to itself, so Clear Body / Full Metal Body / Hyper Cutter / Big Pecks / Keen Eye would block e.g. a self-targeted Close Combat/Draco Meteor drop.
  - ours: `rules/RuleEvaluator.ts:1272` — `if (stages < 0 && !doesAttackerBypassAbilities(attacker, state))` (no `isOpponentCaused` check).
  - PS: clearbody.onTryBoost — "if (source && target === source) return;" (same line in bigpecks, hypercutter, keeneye, fullmetalbody).
  - fix: only call evaluateStatStageReduction when `attacker && attacker.id !== t.id`.
  - FIXED 90d59d6

### X7 Ally abilities' status immunities protect the whole side
- [extra-behaviour] [med] isImmuneToStatus also checks every active ally's `status_immunity_*`, so Immunity / Insomnia / Limber / Inner Focus (flinch) on a partner protect the other Pokémon in doubles. Only Aroma Veil (and Sweet Veil, Pastel Veil, Flower Veil) are side-wide in PS.
  - ours: `CombatantProperties.ts:1542-1555`.
  - PS: immunity.onSetStatus — "if (status.id !== 'psn' && status.id !== 'tox') return;" (target-only handler, no onAlly*); insomnia/limber likewise.
  - fix: restrict the ally loop to an explicit `ally_status_immunity` property (Aroma Veil, Sweet Veil, Pastel Veil).
  - FIXED 6f9f60d (only immunities with protects_allies cover allies)

### X8 Ability suppression and Mold Breaker skipped by stat/accuracy multipliers
- [missing-handler] [med] getPassiveStatMultiplier (multiply_stat: Huge Power, Guts, Hustle, Chlorophyll, Defeatist, Gorilla Tactics, Flare Boost, Grass Pelt, Ice Scales, Compound Eyes) never checks Gastro Acid / Neutralizing Gas suppression, and the defender's breakable stat abilities (Grass Pelt, Ice Scales) aren't bypassed by Mold Breaker.
  - ours: `CombatantProperties.ts:735-760` (uses getAbilityTriggers directly; contrast checkDynamicProperty 654-662 which does check suppression).
  - PS: sim/pokemon.ts ignoringAbility() gates every ability handler; grasspelt flags — "flags: { breakable: 1 },".
  - fix: reuse the suppression check from checkDynamicProperty and skip breakable defender abilities when the attacker bypasses abilities.
  - FIXED 5eec6d6 + 70ce3aa (suppression; breakable defender stat abilities ignored, Grass Pelt test)

## Entries

### adaptability
- no findings (Tera 2.25× STAB not modelled; Tera is out of scope).

### aerilate
- [wrong-scope] [high] The 1.2× rule has no check_is_attacker, so any Normal-type-origin move used by anyone on the field is boosted while an Aerilate Pokémon is active (X4).
  - ours: abilities.ts:42-58 — `check_original_move_type = normal` only.
  - PS: aerilate.onBasePower — "if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);"
  - fix: add check_is_attacker to the multiply_damage rule.
  - FIXED 5eec6d6 (owner Attacker, onBasePower [4915, 4096])
- [missing-handler] [med] No exception list: Weather Ball, Judgment, Multi-Attack, Natural Gift, Revelation Dance, Techno Blast, Terrain Pulse are converted to Flying and boosted.
  - ours: abilities.ts:23-35 convert_move_type normal→flying for every move; `CombatantProperties.ts:1698-1727` has no exclusion.
  - PS: aerilate.onModifyType — "'judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball',"
  - fix: add an excluded-moves parameter (or moveGroups `no_type_change`) to convert_move_type.
  - FIXED c329a48

### aftermath
- [wrong-scope] [med] Contact = "physical" (X3); and fixed-damage contact moves (Seismic Toss, Super Fang, Counter, Endeavor, Final Gambit…) are excluded although PS has no such exclusion.
  - ours: abilities.ts:84-90 `check_move_is_direct_damage Not Equal To`.
  - PS: aftermath.onDamagingHit — "if (!target.hp && this.checkMoveMakesContact(move, source, target, true)) {"
  - fix: remove the check_move_is_direct_damage condition.
  - PARTLY 87557c8: contact now follows PS flags; the fixed-damage exclusion is still there
  - FIXED 09ce61c (exclusion removed)

### air-lock
- [missing-handler] [med] Suppression isn't seen by ability check_weather conditions (X5).
  - ours: abilities.ts:105-118; RuleEvaluator.ts:373.
  - PS: airlock — "suppressWeather: true,"
  - fix: see X5.
  - FIXED 90d59d6

### analytic
- [wrong-scope] [med] "Moves last" is approximated by raw Speed stat comparison (`stats.speed`), ignoring priority, Trick Room, stat stages, paralysis, and switches; PS checks whether any other active Pokémon still has an action queued.
  - ours: abilities.ts:120-145; `RuleEvaluator.ts:610-616` check_is_last uses `c.stats?.speed || c.base_stats?.speed`.
  - PS: analytic.onBasePower — "if (this.queue.willMove(target)) {"
  - fix: have check_is_last read the resolved turn order (actors yet to move this turn).
  - FIXED 17bd635 (check_is_last reads pending_action; the turn preview still estimates Analytic as boosted)

### anger-point
- no findings.

### anger-shell
- [missing-handler] [low] No Sheer Force exception: PS doesn't activate when the attacker's Sheer Force suppressed the move's secondaries (and then lets healing berries be eaten first).
  - ours: abilities.ts:172-234 (no suppress_secondary_effects check).
  - PS: angershell.onDamage — "effect.effectType === \"Move\" && !effect.multihit && !this.suppressingSecondaries()"
  - fix: add a condition that the attacker doesn't have suppress_secondary_effects for a move with secondaries.
  - FIXED (Wave 7, git log "Berserk and Anger Shell": deferred on_hp_drops_below rules skip under suppressingSecondaries; healing berries wait for the check)

### anticipation
- [extra-behaviour] [low] Re-shudders every turn (on_turn_start rule) and also counts Explosion/Self-Destruct; Gen 9 PS only checks on start for super-effective or OHKO moves.
  - ours: abilities.ts:235-272 (on_turn_start rule, check_self_destruct=True).
  - PS: anticipation.onStart — "this.dex.getImmunity(moveType, pokemon) && this.dex.getEffectiveness(moveType, pokemon) > 0 || move.ohko"
  - fix: drop the on_turn_start rule (after X1) and set check_self_destruct False.
  - FIXED cf44309 (on entry only; the Explosion/Self-Destruct check is left)
- [wrong-scope] [low] Status moves of a super-effective type count (e.g. Thunder Wave vs a Water type).
  - ours: `RuleEvaluator.ts:1134-1141` (no category check).
  - PS: anticipation.onStart — "if (move.category === 'Status') continue;"
  - fix: skip status moves in anticipation_shudder.
  - FIXED (Wave 7, git log "Forewarn"): status moves are skipped (PS anticipation.onStart `move.category === 'Status'`)

### arena-trap
- [extra-behaviour] [low] A Pokémon that itself has any trapping ability (Arena Trap, Magnet Pull, Shadow Tag) is never trapped; PS only exempts Shadow Tag holders from Shadow Tag.
  - ours: `TurnResolver.ts:156-158` (`hasShadowTagSelf = doesCombatantTrapOpponents(actor…)` skips the trap check).
  - PS: arenatrap.onFoeTrapPokemon — "if (pokemon.isGrounded()) { pokemon.tryTrap(true);" (no holder exemption; shadowtag has "if (!pokemon.hasAbility('shadowtag') && ...").
  - fix: remove the generic self-trapper exemption; keep it only for Shadow Tag vs Shadow Tag.
  - FIXED (Wave 7, git log "Trapping abilities"): the self exemption is gone; Shadow Tag's rule checks the target's ability (Wave7Lows4.test.ts)

### armor-tail
- [missing-handler] [high] Never triggers on official moves: their priority is always 0 (X3).
  - ours: abilities.ts:295-332 `check_move_priority Greater Than 0`; `CombatantProperties.ts:1150`.
  - PS: armortail.onFoeTryMove — "if ((source.isAlly(armorTailHolder) || move.target === 'all') && move.priority > 0.1) {"
  - fix: see X3.
  - FIXED 87557c8 (priority from PS; test 342ac76)
- [missing-handler] [med] Not bypassed by Mold Breaker (PS breakable).
  - ours: `turn/TurnMoveExecutor.ts:385-402` broadcasts on_before_move_execution without a bypass check.
  - PS: armortail — "flags: { breakable: 1 },"
  - fix: skip the target side's on_before_move_execution blocks when the attacker bypasses abilities.
  - FIXED 70ce3aa

### aroma-veil
- [wrong-value] [med] Blocks "cursed_body" and "psychic_noise" pseudo-statuses that don't exist as statuses, while Cursed Body's actual disable bypasses immunity entirely (disable_move pushes `disabled` directly), so Aroma Veil doesn't stop Cursed Body's Disable as PS does; `disable` vs our status name `disabled` also don't match.
  - ours: abilities.ts:333-494; `RuleEvaluator.ts:1192-1201` disable_move (no isImmuneToStatus); `CombatantProperties.ts:502-505` STATUS_CANON has no disabled→disable.
  - PS: aromaveil.onAllyTryAddVolatile — "if (['attract', 'disable', 'encore', 'healblock', 'taunt', 'torment'].includes(status.id)) {"
  - fix: use the engine's real volatile names and route disable_move through isImmuneToStatus.
  - FIXED 54d4a0a + 6f9f60d (the six PS volatiles, ally-wide; disable_move asks isImmuneToStatus)
- [missing-handler] [low] Not bypassed by Mold Breaker for volatiles added outside applyRuleResult. unsure: depends on how Taunt/Encore are applied (MoveMechanics). Settle by tracing a Taunt from a Mold Breaker user.
  - ours: abilities.ts:333.
  - PS: aromaveil — "flags: { breakable: 1 },"
  - fix: check doesAttackerBypassAbilities wherever volatile statuses are added.
  - PARTLY 70ce3aa: statuses through applyRuleResult/isImmuneToStatus honour Mold Breaker; Taunt/Encore/Torment moves are still unimplemented (Wave 3)
  - FIXED (Wave 7, git log "Mold Breaker gaps"): already (Taunt is a generic PS volatile through isImmuneToStatus since Wave 3); regression test

### as-one-glastrier
- [missing-handler] [med] The Unnerve half (block_item_effect berry) is only read by the turn preview, not the resolver, so foes still eat berries.
  - ours: abilities.ts:495-533; block_item_effect read only in `TurnPreviewCalculator.ts:157-158`; resolver berry check uses `block_berry_consumption` (`turn/TurnShared.ts:214-219`).
  - PS: asoneglastrier.onFoeTryEatItem — "return !this.effectState.unnerved;"
  - fix: use block_berry_consumption (as Unnerve does) or make TurnShared read block_item_effect.
  - PARTLY 38c7c1b: as Unnerve
  - FIXED 1a199cf (status-cure berries too)
- [wrong-scope] [low] Chilling Neigh half triggers on any faint where it is the "attacker" (including non-move KOs passed with the actor); PS requires the KO to be from a move.
  - ours: abilities.ts:521-532 on_fainting + check_is_attacker; `turn/TurnShared.ts:602-612`.
  - PS: asoneglastrier.onSourceAfterFaint — "if (effect && effect.effectType === 'Move') {"
  - fix: add a damaging-move condition (as on_foe_ko does).
  - FIXED (Wave 7, already: see beast-boost)

### as-one-spectrier
- [missing-handler] [med] Same Unnerve gap as as-one-glastrier.
  - ours: abilities.ts:534-572.
  - PS: asonespectrier.onFoeTryEatItem — "return !this.effectState.unnerved;"
  - fix: as above.
  - PARTLY 38c7c1b: as Unnerve
  - FIXED 1a199cf (status-cure berries too)

### aura-break
- no findings.

### bad-dreams
- [missing-handler] [low] Doesn't hit Comatose foes.
  - ours: abilities.ts:604-623 `only_if_status=sleep` (hasStatus only).
  - PS: baddreams.onResidual — "if (target.status === 'slp' || target.hasAbility('comatose')) {"
  - fix: let only_if_status sleep also match comatose_status_treatment.
  - FIXED (Wave 7, git log "Residual triggers"): deal_damage only_if_status sleep also matches comatose_status_treatment

### ball-fetch
- no findings (no battle effect in PS: "flags: {},").

### battery
- [wrong-scope] [med] Boosts allies' physical moves too (category "Any"); PS boosts only allies' special moves.
  - ours: abilities.ts:641-669 `check_move_category value=Any`.
  - PS: battery.onAllyBasePower — "if (attacker !== this.effectState.target && move.category === 'Special') {"
  - fix: change value to "Special".
  - FIXED 5eec6d6 (Special only, owner Attacker Side, onAllyBasePower [5325, 4096])

### battle-armor
- [missing-handler] [low] Not bypassed by Mold Breaker.
  - ours: abilities.ts:670-686; `turn/TurnMoveExecutor.ts:637` and `DamageCalculator.ts:129` check critical_immunity without a bypass check.
  - PS: battlearmor — "flags: { breakable: 1 },"
  - fix: skip critical_immunity when doesAttackerBypassAbilities(attacker).
  - FIXED 70ce3aa (executor crit check)

### battle-bond
- [wrong-value] [med] Implements the Gen 7 Ash-Greninja transformation; Gen 9 PS Battle Bond gives +1 Atk/SpA/Spe once instead (Ash form is only reached via greninjabond and Water Shuriken becomes 3 hits).
  - ours: abilities.ts:687-742 on_foe_ko → change_form greninja-ash.
  - PS: battlebond.onSourceAfterFaint — "this.boost({ atk: 1, spa: 1, spe: 1 }, source, source, this.effect);"
  - fix: replace change_form with modify_stat +1 Atk/SpA/Spe (once), species greninja-bond; add Water Shuriken hits=3 for greninja-ash.
  - FIXED 4d7ca45 (Gen 9 boost once; the form change remains a homebrew on_foe_ko change_form)

### beads-of-ruin
- no findings.

### beast-boost
- [wrong-value] [med] Picks the highest **base** stat; PS picks the highest actual (unboosted) stat, so EVs/nature can change the result.
  - ours: abilities.ts:764-785; `rules/ruleHelpers.ts:41-55` getHighestBaseStatKey reads `base_stats`.
  - PS: beastboost.onSourceAfterFaint — "const bestStat = source.getBestStat(true, true);"
  - fix: compare the computed stats (`stats`, no stages) in boost_highest_stat.
  - FIXED a41bbeb (actual stats without stages/modifiers)
- [wrong-scope] [low] Triggers for non-move KOs where the KOer is passed as actor; PS needs a move KO ("if (effect && effect.effectType === 'Move') {").
  - ours: abilities.ts:764-785; `turn/TurnShared.ts:602-612`.
  - PS: beastboost.onSourceAfterFaint — "if (effect && effect.effectType === 'Move') {"
  - fix: add a damaging-move condition.
  - FIXED (Wave 7, already: on_fainting runs only from handleFaintAbilities, which the executor calls for a move KO; a Rocky Helmet / poison KO doesn't boost; test in git log "Berserk and Anger Shell")

### berserk
- [missing-handler] [low] Same Sheer Force exception as anger-shell.
  - ours: abilities.ts:786-815.
  - PS: berserk.onDamage — "effect.effectType === \"Move\" && !effect.multihit && !this.suppressingSecondaries()"
  - fix: as anger-shell.
  - FIXED (Wave 7, git log "Berserk and Anger Shell")

### big-pecks
- [wrong-scope] [med] Blocks self-inflicted Defense drops (X6).
  - ours: abilities.ts:816-839; RuleEvaluator.ts:1272.
  - PS: bigpecks.onTryBoost — "if (source && target === source) return;"
  - fix: X6.
  - FIXED 90d59d6

### blaze
- [wrong-scope] [high] No check_is_attacker: boosts any Fire move on the field while the holder is low, including a foe's Fire move into the Blaze Pokémon (X4).
  - ours: abilities.ts:840-872.
  - PS: blaze.onModifyAtk — "if (move.type === 'Fire' && attacker.hp <= attacker.maxhp / 3) {"
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, Attack step)
- [wrong-value] [low] Threshold is ≤33% instead of ≤1/3 (e.g. 100/300 HP = 33.3% doesn't trigger).
  - ours: abilities.ts:851-855 `value=33`; RuleEvaluator.ts:465-467.
  - PS: blaze.onModifyAtk — "attacker.hp <= attacker.maxhp / 3"
  - fix: value "33.334" or support a fraction threshold (1/3).
  - FIXED 5eec6d6 (threshold 33.3334% = hp <= maxhp/3)

### bulletproof
- [wrong-scope] [med] Name heuristics block Bullet Punch (prefix `bullet-`; PS Bullet Punch has no bullet flag) and miss bullet-flag moves not in moveGroups and without ball/bomb/sphere in the name (e.g. Rock Blast, Acid Spray, Magnet Bomb is matched, Rock Blast is not); no Mold Breaker bypass.
  - ours: abilities.ts:873-907; `turn/TurnMoveExecutor.ts:447-484`; moveGroups.json `bullet`/`ball` lists.
  - PS: bulletproof.onTryHit — "if (move.flags['bullet']) {" ; flags "{ breakable: 1 }"; data/moves.ts bulletpunch flags has no bullet.
  - fix: drive it from PS bullet flags (X3) and add the bypass check.
  - FIXED e804a85 (PS bullet flag only; Mold Breaker bypass)

### cheek-pouch
- [wrong-value] [low] Heals floor(maxHP × 0.33) instead of maxHP/3, and ignores Heal Block.
  - ours: `turn/TurnShared.ts:246`, `TurnResolver.ts:409` — `Math.floor(c.max_hp * 0.33)`.
  - PS: cheekpouch.onEatItem — "this.heal(pokemon.baseMaxhp / 3);"
  - fix: use max_hp / 3.
  - PARTLY (Wave 7, git log "Heal rounding"): floor(maxhp / 3) now; Heal Block still not checked
  - FIXED (Wave 7, git log "Cheek Pouch vs Heal Block": the extra heal checks block_healing)

### chilling-neigh
- [wrong-scope] [low] Triggers on non-move KOs (see beast-boost).
  - ours: abilities.ts:938-961.
  - PS: chillingneigh.onSourceAfterFaint — "if (effect && effect.effectType === 'Move') {"
  - fix: as beast-boost.
  - FIXED (Wave 7, already: see beast-boost)

### chlorophyll
- [missing-handler] [med] Still doubles Speed under Cloud Nine/Air Lock (X5).
  - ours: abilities.ts:962-987.
  - PS: chlorophyll.onModifySpe — "if (['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) {"
  - fix: X5.
  - FIXED 90d59d6

### clear-body
- [wrong-scope] [med] Blocks self-inflicted drops (X6).
  - ours: abilities.ts:988-1009; RuleEvaluator.ts:1272.
  - PS: clearbody.onTryBoost — "if (source && target === source) return;"
  - fix: X6.
  - FIXED 90d59d6

### cloud-nine
- [missing-handler] [med] Same as air-lock (X5).
  - ours: abilities.ts:1010-1024.
  - PS: cloudnine — "suppressWeather: true,"
  - fix: X5.
  - FIXED 90d59d6

### color-change
- [wrong-scope] [low] PS skips when the holder already has the move's type (`hasType`); ours only skips when the holder is mono-typed of that type, so a dual-type holder hit by a move matching one of its types becomes mono-typed.
  - ours: `turn/TurnMoveExecutor.ts:838` — `target.types?.length === 1 && target.types[0] === moveType`.
  - PS: colorchange.onAfterMoveSecondary — "type !== '???' && !target.hasType(type)"
  - fix: skip when `target.types` includes the move type.
  - FIXED (Wave 7, git log "Color Change": skips when any of its types matches)

### comatose
- no findings in this pass beyond the known Comatose items in DOCS/ability_issues.md (not re-checked in depth; unsure).

### commander
- [wrong-scope] [med] On Tatsugiri's entry, +2 to every stat goes to **all allies including Tatsugiri itself**; PS gives +2 only to Dondozo, makes Tatsugiri "commanding" (untargetable, skips its actions), works only in doubles, and also triggers when Dondozo enters after Tatsugiri.
  - ours: abilities.ts:1055-1113 (target all_allies; resolveTargets all_allies includes self, `RuleEvaluator.ts:329`).
  - PS: commander.onUpdate — "pokemon.addVolatile('commanding'); ally.addVolatile('commanded', pokemon);" ; data/conditions.ts commanded.onStart boosts the Dondozo.
  - fix: boost only the Dondozo ally; add a commanding volatile (semi-invulnerable, no action) for Tatsugiri; also fire on Dondozo's entry.
  - PARTLY 814e5dd: only the Dondozo is boosted; Commanding (untargetable, skips its move, can't switch) / Commanded statuses; not yet: activating on Dondozo's later entry, ending when the Dondozo faints
  - FIXED e73812e (on_update: a later Dondozo entry starts it; a fainted Dondozo ends Commanding)

### competitive
- [wrong-scope] [low] Doesn't trigger from Sticky Web (our hazard runs with the entrant as its own "attacker", so the drop isn't opponent-caused).
  - ours: abilities.ts:1114-1132; `turn/TurnShared.ts:535` runRules('on_enter_field', hazard rules, { attacker: inCombatant }).
  - PS: data/moves.ts stickyweb.condition.onSwitchIn — "this.boost({ spe: -1 }, pokemon, pokemon.side.foe.active[0], this.dex.getActiveMove('stickyweb'));" (foe is the source → Competitive/Defiant trigger).
  - fix: pass a foe as the source for hazard stat drops.
  - FIXED (Wave 7, already: hazard rules run with isHazard, so modify_stat is foeCaused since Wave 5 X6 (4d58866); test in git log "Sticky Web")

### compound-eyes
- no findings.

### contrary
- no findings (Mold Breaker bypass is handled in applyRuleResult).

### corrosion
- no findings.

### costar
- [missing-handler] [low] Doesn't copy the crit-stage volatiles (Focus Energy, Dragon Cheer, Laser Focus); also fires only via X1's limited entry paths.
  - ours: abilities.ts:1187-1201; `RuleEvaluator.ts:1097-1106` copies stat_stages only.
  - PS: costar.onStart — "const volatilesToCopy = ['dragoncheer', 'focusenergy', 'gmaxchistrike', 'laserfocus'];"
  - fix: also copy those volatiles in copy_ally_stat_stages.
  - FIXED (Wave 7, git log "Costar copies the crit volatiles"): copy_ally_stat_stages shares copyCritVolatiles with Psych Up / Transform; Costar fires on every switch-in (Wave 2b)

### cotton-down
- no findings for the ability itself (see defiant for the Defiant/Competitive interaction).

### cud-chew
- no findings.

### curious-medicine
- [extra-behaviour] [low] Also clears the holder's own stat stages (target all_allies includes self), e.g. stages passed by Baton Pass.
  - ours: abilities.ts:1236-1253; `RuleEvaluator.ts:329` all_allies includes the user.
  - PS: curiousmedicine.onStart — "for (const ally of pokemon.adjacentAllies()) {"
  - fix: target allies other than self (new target or a check_target_is_self Not Equal condition).
  - FIXED (Wave 7, git log "Self-inflicted drop scope"): target other_allies (PS curiousmedicine.onStart adjacentAllies)

### cursed-body
- no findings (see aroma-veil for the Disable-immunity gap).

### cute-charm
- [missing-handler] [med] No gender check: infatuation lands on same-gender and genderless Pokémon (no gender logic anywhere in src/engine; grep "gender" = 0 hits).
  - ours: abilities.ts:1278-1307; `data/statuses.ts:348` infatuated.
  - PS: data/conditions.ts attract.onStart — "if (!(pokemon.gender === 'M' && source.gender === 'F') && !(pokemon.gender === 'F' && source.gender === 'M')) {"
  - fix: add a gender-compatibility check to applying infatuated/infatuation.
  - FIXED 2619741 (unknown genders are let through)
- [wrong-scope] [med] Contact = "physical" (X3).
  - ours: abilities.ts:1290; RuleEvaluator.ts:590.
  - PS: cutecharm.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target)) {"
  - fix: X3.
  - FIXED 87557c8

### damp
- [extra-behaviour] [med] Also blocks Final Gambit, Grudge, Healing Wish, Lunar Dance and Memento (every MoveMechanics move with self_destruct_move); PS blocks only Explosion, Self-Destruct, Mind Blown, Misty Explosion.
  - ours: abilities.ts:1308-1326; `turn/TurnMoveExecutor.ts:136-150` (`isExplosive` = any self_destruct_move or recoil_half_hp_move); MoveMechanics self_destruct_move on explosion, final-gambit, grudge, healing-wish, lunar-dance, memento, misty-explosion, self-destruct.
  - PS: damp.onAnyTryMove — "if (['explosion', 'mindblown', 'mistyexplosion', 'selfdestruct'].includes(effect.id)) {"
  - fix: gate Damp on a moveGroups `explosion` list (those four ids).
  - FIXED 139e10a (Grudge no longer self-destructs; Damp skips the ifHit moves)
- [missing-handler] [low] Not bypassed by a Mold Breaker user's explosion.
  - ours: `turn/TurnMoveExecutor.ts:141-150` (no bypass check).
  - PS: damp — "flags: { breakable: 1 },"
  - fix: skip Damp when the user bypasses abilities.
  - FIXED (Wave 7, git log "Mold Breaker gaps"): the Damp check passes the exploding user as the attacker, so a breakable Damp is ignored

### dancer
- [wrong-scope] [low] Dance detection is a name substring ("dance"): Rain Dance (no dance flag in PS) triggers it; Aqua Step and Clangorous Soul (dance flag) don't.
  - ours: abilities.ts:1327-1343; `turn/TurnMoveExecutor.ts:1181,1187`.
  - PS: data/moves.ts raindance — "flags: { metronome: 1 },"; dance flag is on aquastep, clangoroussoul, dragondance, featherdance, fierydance, lunardance, petaldance, quiverdance, revelationdance, swordsdance, teeterdance, victorydance.
  - fix: X3 (real dance flags) or a moveGroups `dance` list.
  - FIXED (already: Wave 1 PS flags, moveHasFlag dance; regression test Wave7Lows4.test.ts "Re-checked")

### dark-aura
- [extra-behaviour] [low] Two aura holders stack (1.33²); PS applies only one booster per move.
  - ours: abilities.ts:1344-1374; `CombatantProperties.ts:1027-1065` (multiplies every apply_aura found).
  - PS: darkaura.onAnyBasePower — "if (move.auraBooster !== this.effectState.target) return;"
  - fix: apply each aura type at most once per move.
  - FIXED (Wave 7, git log "Aura stacking"): one holder per aura boosts a move (PS move.auraBooster); keyed by the aura source, so a homebrew aura works the same

### dauntless-shield
- [wrong-scope] [med] Boosts on every entry; Gen 9 PS boosts once per battle.
  - ours: abilities.ts:1375-1399 (on_enter_field, no `once`).
  - PS: dauntlessshield.onStart — "if (pokemon.shieldBoost) return; pokemon.shieldBoost = true;"
  - fix: add `once: true` to the rule.
  - FIXED d240387

### dazzling
- [missing-handler] [high] Never triggers on official moves (priority always 0, X3); not bypassed by Mold Breaker. Same as armor-tail.
  - ours: abilities.ts:1400-1437.
  - PS: dazzling.onFoeTryMove — "if ((source.isAlly(dazzlingHolder) || move.target === 'all') && move.priority > 0.1) {"; "flags: { breakable: 1 },"
  - fix: X3 + bypass check.
  - PARTLY 87557c8: triggers now (test 342ac76); the Mold Breaker bypass is Wave 2 (breakable)
  - FIXED 70ce3aa (broadcastBattleEvent ignores breakable abilities during a Mold Breaker move)

### defeatist
- no findings.

### defiant
- [wrong-scope] [med] Doesn't trigger from drops caused by a foe's ability on contact (Gooey, Tangling Hair, Cotton Down) or Sticky Web: those drops are applied with the dropped Pokémon (or the entrant) as `attacker`, so they don't count as opponent-caused.
  - ours: abilities.ts:1474-1492; `RuleEvaluator.ts:1262` (`isOpponentCaused = attacker.id !== t.id`; for Gooey the event attacker IS the dropped Pokémon); `turn/TurnShared.ts:535` (hazards).
  - PS: defiant.onAfterEachBoost — "if (!source || target.isAlly(source)) { return; }" with gooey.onDamagingHit — "this.boost({ spe: -1 }, source, target, null, true);" (source of the boost = the Gooey holder).
  - fix: record the rule owner (not the event attacker) as the source of stat changes from abilities/hazards.
  - FIXED 90d59d6 (drops carry their source; Sticky Web counts as the foe)

### delta-stream
- [missing-handler] [med] Doesn't block other weathers or end when the holder leaves; X2 re-sets it each turn and it never clears.
  - ours: abilities.ts:1493-1524; no strong-weather handling in src/engine besides data/fields.ts.
  - PS: deltastream.onAnySetWeather — "if (this.field.getWeather().id === 'deltastream' && !strongWeathers.includes(weather.id)) return false;"; onEnd — "this.field.clearWeather();"
  - fix: add a "strong weather" flag on the weather (blocks set_weather of non-strong weathers) and clear it on the holder's switch-out/faint unless another holder remains.
  - FIXED 0f7329d (strong weather; the Strong Winds WeatherMechanics entry is still missing)

### desolate-land
- [missing-handler] [med] Same as delta-stream.
  - ours: abilities.ts:1525-1556.
  - PS: desolateland.onAnySetWeather — "if (this.field.getWeather().id === 'desolateland' && !strongWeathers.includes(weather.id)) return false;"; onEnd — "this.field.clearWeather();"
  - fix: as delta-stream.
  - FIXED 0f7329d (strong weather: blocks non-strong, ends when no holder is left)

### disguise
- no findings beyond the known confusion gap.

### download
- [missing-handler] [med] Data is a display badge only; the engine's `download_boost` action exists but no rule uses it, so Download never boosts.
  - ours: abilities.ts:1611-1627 (on_turn_start display_badge); `RuleEvaluator.ts:1042-1058` download_boost unused by official data.
  - PS: download.onStart — "if (totaldef && totaldef >= totalspd) { this.boost({ spa: 1 }); } else if (totalspd) { this.boost({ atk: 1 }); }"
  - fix: on_enter_field → download_boost (and X1).
  - FIXED cf44309 (on_enter_field download_boost)

### dragons-maw
- [wrong-scope] [high] No check_is_attacker: boosts every Dragon move on the field, including foes' Dragon moves into Regidrago (X4).
  - ours: abilities.ts:1669-1693.
  - PS: dragonsmaw.onModifyAtk — "if (move.type === 'Dragon') {" (attacker's own ModifyAtk/SpA)
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, Attack step)

### drizzle
- [extra-behaviour] [high] X2: re-summons rain every turn; never expires.
  - ours: abilities.ts:1694-1725.
  - PS: drizzle.onStart — "this.field.setWeather('raindance');"
  - fix: X2.
  - FIXED 0f7329d

### drought
- [extra-behaviour] [high] X2: same as drizzle.
  - ours: abilities.ts:1726-1757.
  - PS: drought.onStart — "this.field.setWeather('sunnyday');"
  - fix: X2.
  - FIXED 0f7329d

### dry-skin
- [wrong-scope] [high] The Fire ×1.25 rule has no check_is_target: it also boosts the holder's own Fire moves and any Fire move between other Pokémon (X4).
  - ours: abilities.ts:1781-1800.
  - PS: dryskin.onSourceBasePower — "if (move.type === 'Fire') { return this.chainModify(1.25); }" (runs only when the holder is the target)
  - fix: add check_is_target.
  - FIXED 5eec6d6 (owner Target, onSourceBasePower step)
- [missing-handler] [med] Turn-end heal/damage ignore Cloud Nine/Air Lock (X5).
  - ours: abilities.ts:1801-1849.
  - PS: dryskin.onWeather — "if (target.effectiveWeather() !== effect.id) return;"
  - fix: X5.
  - FIXED 90d59d6

### early-bird
- [missing-handler] [med] Data is a badge only, so the engine's Early Bird hook (`early_bird_active` doubling the wake roll) never fires for the official ability. (The hook's own model, doubling the wake chance, also differs from PS, which ticks the sleep counter twice.)
  - ours: abilities.ts:1850-1866; `RuleEvaluator.ts:639-641` reads early_bird_active, which no official rule provides.
  - PS: data/conditions.ts slp.onBeforeMove — "if (pokemon.hasAbility('earlybird')) { pokemon.statusState.time--; }"
  - fix: add a passive early_bird_active action (and model sleep turns as PS does if sleep gets a counter).
  - FIXED af3ba3f (passive early_bird_active: the sleep counter drops by 2)

### earth-eater
- no findings.

### effect-spore
- no new findings (its roll model is in the known gaps; contact also suffers X3).

### electric-surge
- [extra-behaviour] [high] X2 (terrain re-set every turn, no 5-turn duration).
  - ours: abilities.ts:1933-1964.
  - PS: electricsurge.onStart — "this.field.setTerrain('electricterrain');"
  - fix: X2.
  - FIXED 0f7329d

### electromorphosis
- [missing-handler] [low] The "Charged" status it adds has no rule, so the next Electric move isn't doubled (the status is only removed on Electric move use).
  - ours: `turn/TurnMoveExecutor.ts:772-781` adds `Charged`; `data/statuses.ts` has no charged entry; `turn/TurnMoveExecutor.ts:1167-1170` only removes it.
  - PS: electromorphosis.onDamagingHit — "target.addVolatile('charge');"; data/moves.ts charge.condition.onBasePower — "if (move.type === 'Electric') { ... return this.chainModify(2);"
  - fix: add a `charged` status with a check_move_type electric ×2 base-power rule.
  - FIXED (Wave 7, git log "Move power modifiers": the 'Charged' status now doubles Electric moves)
- [wrong-scope] [low] Skipped when the attacker has Mold Breaker; PS Electromorphosis isn't breakable.
  - ours: `turn/TurnMoveExecutor.ts:773` (`&& !attackerBypasses`).
  - PS: electromorphosis — "flags: {},"
  - fix: drop the bypass check.
  - FIXED 70ce3aa (only breakable target abilities are skipped)

### emergency-exit
- [missing-handler] [low] Only checked after move damage; residual damage (weather, poison, hazards on entry…) never triggers it. unsure: settle by a test with poison taking it below 50%.
  - ours: `turn/TurnShared.ts:263-280`, called only from `turn/TurnMoveExecutor.ts:812,1055-1056,1118`.
  - PS: emergencyexit.onEmergencyExit — "if (!target.hp || target.hp > target.maxhp / 2 || originalHp <= target.maxhp / 2) return;" (sim/battle.ts runs EmergencyExit after residual damage as well as after moves)
  - fix: run the HP-milestone check after residual ticks too.
  - FIXED (Wave 7, git log "Residual triggers"): triggerEmergencyExit (TurnShared) also runs after the residual damage, from the HP each Pokémon had before the residuals

### fairy-aura
- [extra-behaviour] [low] Same aura stacking as dark-aura.
  - ours: abilities.ts:1995-2025.
  - PS: fairyaura.onAnyBasePower — "if (move.auraBooster !== this.effectState.target) return;"
  - fix: as dark-aura.
  - FIXED (Wave 7, git log "Aura stacking"): same fix as dark-aura

### filter
- [wrong-scope] [high] No check_is_target: also cuts the holder's own super-effective attacks by 25% (X4).
  - ours: abilities.ts:2026-2049.
  - PS: filter.onSourceModifyDamage — "if (target.getMoveHitData(move).typeMod > 0) {"
  - fix: add check_is_target.
  - FIXED 5eec6d6 (owner Target, ModifyDamage step)

### flame-body
- [wrong-scope] [med] Contact = "physical" (X3): non-contact physical moves (Earthquake, Rock Slide, Bullet Seed…) can burn the attacker; special contact moves (Grass Knot, Draining Kiss, Petal Dance is physical) never can.
  - ours: abilities.ts:2050-2079; RuleEvaluator.ts:590.
  - PS: flamebody.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target)) {"
  - fix: X3.
  - FIXED 87557c8

### flare-boost
- no findings.

### flash-fire
- [missing-handler] [high] Absorbing a Fire move sets `powered_up_by_fire` on the holder, but nothing reads that flag, so the 1.5× Fire boost never applies; the flag also isn't cleared on switch-out.
  - ours: abilities.ts:2108-2125; `CombatantProperties.ts:1307-1308` (activateFlag), `turn/TurnMoveExecutor.ts:623-625` (sets it); grep `powered_up_by` finds no reader; `turn/TurnShared.ts:406-450` revertCombatantState doesn't clear it.
  - PS: flashfire.condition.onModifyAtk — "if (move.type === 'Fire' && attacker.hasAbility('flashfire')) { ... return this.chainModify(1.5);" (same for onModifySpA); flashfire.onEnd — "pokemon.removeVolatile('flashfire');"
  - fix: add a passive multiply_stat (or multiply_damage + check_is_attacker) gated on check_combatant_field powered_up_by_fire True and check_move_type fire; clear the flag on switch-out.
  - FIXED 58d983d (poweredUpModifier at the Attack step; flag cleared on switch-out)

### flower-gift
- [missing-handler] [low] Uses raw weather (X5); not restricted to Cherrim (PS only boosts when the holder is Cherrim).
  - ours: `CombatantProperties.ts:862-881`.
  - PS: flowergift.onAllyModifyAtk — "if (this.effectState.target.baseSpecies.baseSpecies !== 'Cherrim') return;"
  - fix: X5; optionally a check_species condition.
  - FIXED (Wave 7, git log "Flower Gift"): check_species cherrim (include_forms) on the rule; the weather is effectiveWeather of the boosted Pokémon (Cloud Nine, Utility Umbrella)

### flower-veil
- [wrong-scope] [low] Also blocks drops a Grass Pokémon inflicts on itself (X6-style; Flower Veil check sits in evaluateStatStageReduction).
  - ours: `CombatantProperties.ts:1434-1447`.
  - PS: flowerveil.onAllyTryBoost — "if ((source && target === source) || !target.hasType('Grass')) return;"
  - fix: X6.
  - FIXED (Wave 7, git log "Self-inflicted drop scope"): already (Wave 5 X6: the stat-drop checks run only for drops another Pokémon causes); regression test

### fluffy
- [wrong-scope] [high] Neither rule has check_is_target: the holder's own contact moves are halved and its own Fire moves doubled, and so are other Pokémon's (X4); contact = physical (X3).
  - ours: abilities.ts:2156-2203 (2173, 2196 multiply_damage, conditions check_move_flag contact / check_move_type fire only).
  - PS: fluffy.onSourceModifyDamage — "if (move.type === 'Fire') mod *= 2; if (move.flags['contact']) mod /= 2;"
  - fix: add check_is_target to both rules.
  - PARTLY 87557c8: contact follows PS flags; the missing check_is_target (X4) is Wave 2
  - FIXED 5eec6d6 (owner Target)

### forecast
- [missing-handler] [low] `forecast_active` is never read; Castform doesn't change type/form.
  - ours: abilities.ts:2204-2233; grep `forecast_active` outside data = 0 hits.
  - PS: forecast.onWeatherChange — "case 'sunnyday': case 'desolateland': if (pokemon.species.id !== 'castformsunny') forme = 'Castform-Sunny';"
  - fix: on_form_shift change_form rules per weather (like Ice Face).
  - FIXED (Wave 7, git log "Illusion, Forecast": on_form_shift change_form to Castform-Sunny / -Rainy / -Snowy with the type, revert otherwise; checked at turn start and end, PS also on the weather change itself)

### forewarn
- [missing-handler] [low] Badge only; doesn't reveal the foe's strongest move.
  - ours: abilities.ts:2234-2250.
  - PS: forewarn.onStart — "this.add('-activate', pokemon, 'ability: Forewarn', warnMoveName, `[of] ${warnTarget}`);"
  - fix: an info action like frisk_opponents.
  - FIXED (Wave 7, git log "Forewarn"): forewarn_reveal on entry: the foes' highest-power move per PS forewarn.onStart (OHKO 150, Counter / Metal Burst / Mirror Coat 120, variable 80); a tie is the DM's pick (roll forewarn_<id>)

### friend-guard
- [missing-handler] [low] Not bypassed by a Mold Breaker attacker (only the defender's own abilities are bypassed).
  - ours: abilities.ts:2251-2275; `CombatantProperties.ts:939-946` (bypass only when the entity is the defender).
  - PS: friendguard — "flags: { breakable: 1 },"
  - fix: treat breakable ally-side defensive rules as bypassable too.
  - FIXED 70ce3aa (breakable defending-side damage rules)

### frisk
- [missing-handler] [low] Badge only; the existing `frisk_opponents` action isn't used.
  - ours: abilities.ts:2276-2292; `RuleEvaluator.ts:1061-1075`.
  - PS: frisk.onStart — "this.add('-item', target, target.getItem().name, '[from] ability: Frisk', `[of] ${pokemon}`);"
  - fix: on_enter_field → frisk_opponents.
  - FIXED cf44309 (on_enter_field frisk_opponents)

### full-metal-body
- [wrong-scope] [med] Blocks self-inflicted drops (X6).
  - ours: abilities.ts:2293-2314.
  - PS: fullmetalbody.onTryBoost — "if (source && target === source) return;"
  - fix: X6.
  - FIXED 90d59d6
- [wrong-scope] [low] Bypassed by Mold Breaker; PS Full Metal Body isn't breakable.
  - ours: `RuleEvaluator.ts:1272` skips every reduction check when the attacker bypasses abilities.
  - PS: fullmetalbody — "flags: {},"
  - fix: mark breakable vs non-breakable immunity rules (e.g. an `unbreakable` flag) and honour it in applyRuleResult.
  - FIXED 70ce3aa (stat-drop bypass needs a breakable ability)

### fur-coat
- [wrong-scope] [low] Halves physical-move damage instead of doubling Defense, so special moves that hit Defense (Psyshock, Psystrike, Secret Sword) aren't reduced.
  - ours: abilities.ts:2315-2343 (check_move_category Physical → multiply_damage 0.5).
  - PS: furcoat.onModifyDef — "return this.chainModify(2);"
  - fix: passive multiply_stat Defense ×2 (with Mold Breaker handling, X8).
  - FIXED 5eec6d6 (multiply_stat Defense x2 (onModifyDef))

### gale-wings
- no findings.

### galvanize
- [wrong-scope] [high] Same as aerilate: the 1.2× rule boosts every Normal-origin move on the field (X4).
  - ours: abilities.ts:2359-2399.
  - PS: galvanize.onBasePower — "if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);"
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, onBasePower [4915, 4096])
- [missing-handler] [med] No exception list (Weather Ball, Judgment, Terrain Pulse…).
  - ours: abilities.ts:2359-2399.
  - PS: galvanize.onModifyType — "'judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball',"
  - fix: as aerilate.
  - FIXED c329a48

### gluttony
- no findings.

### good-as-gold
- no findings.

### gooey
- [wrong-scope] [med] Contact = "physical" (X3); the Speed drop doesn't count as foe-caused for Defiant/Competitive (see defiant).
  - ours: abilities.ts:2445-2473.
  - PS: gooey.onDamagingHit — "this.boost({ spe: -1 }, source, target, null, true);"
  - fix: X3; defiant fix.
  - PARTLY 87557c8: contact follows PS flags; the foe-caused drop for Defiant/Competitive is still open
  - FIXED 90d59d6

### gorilla-tactics
- no findings.

### grass-pelt
- [missing-handler] [low] Mold Breaker doesn't bypass it (X8).
  - ours: abilities.ts:2508-2534.
  - PS: grasspelt — "flags: { breakable: 1 },"
  - fix: X8.
  - FIXED 70ce3aa

### grassy-surge
- [extra-behaviour] [high] X2.
  - ours: abilities.ts:2535-2566.
  - PS: grassysurge.onStart — "this.field.setTerrain('grassyterrain');"
  - fix: X2.
  - FIXED 0f7329d

### grim-neigh
- [wrong-scope] [low] Non-move KOs (see beast-boost).
  - ours: abilities.ts:2567-2590.
  - PS: grimneigh.onSourceAfterFaint — "if (effect && effect.effectType === 'Move') {"
  - fix: as beast-boost.
  - FIXED (Wave 7, already: see beast-boost)

### guard-dog
- [missing-handler] [high] The Intimidate reversal never fires because our Intimidate drop isn't tagged as Intimidate (see intimidate), so Guard Dog takes the −1 Atk.
  - ours: abilities.ts:2613 intimidate_boost; `RuleEvaluator.ts:1273` (`mod.source === 'intimidate'`), abilities.ts:3474-3488 (Intimidate's modify_stat has no source).
  - PS: guarddog.onTryBoost — "if (effect.name === 'Intimidate' && boost.atk) { delete boost.atk; this.boost({ atk: 1 }, target, target, null, false, true);"
  - fix: see intimidate.
  - FIXED cf44309 (Intimidate tagged; SwitchInAbilities.test.ts)

### gulp-missile
- [wrong-scope] [low] Spit-back is skipped when the attacker has Mold Breaker; PS Gulp Missile isn't breakable.
  - ours: `turn/TurnMoveExecutor.ts:816` (`if (!attackerBypasses && ...)` around on_hit_taken).
  - PS: gulpmissile — "flags: { cantsuppress: 1, notransform: 1 },"
  - fix: run non-breakable on_hit_taken rules even when the attacker bypasses abilities.
  - FIXED 70ce3aa

### guts
- no findings.

### hadron-engine
- [missing-handler] [med] The Sp. Atk boost in Electric Terrain is missing (data only sets the terrain).
  - ours: abilities.ts:2852-2883.
  - PS: hadronengine.onModifySpA — "if (this.field.isTerrain('electricterrain')) { ... return this.chainModify([5461, 4096]);"
  - fix: passive multiply_stat Sp. Atk 5461/4096 with check_terrain Electric.
  - FIXED 651fb63
- [extra-behaviour] [high] X2 (terrain re-set every turn).
  - ours: abilities.ts:2868-2882.
  - PS: hadronengine.onStart — "if (!this.field.setTerrain('electricterrain') && ...)"
  - fix: X2.
  - FIXED 0f7329d

### harvest
- [extra-behaviour] [low] Restores any consumed held item (Focus Sash, White Herb, gems…); PS only restores Berries.
  - ours: `TurnResolver.ts:421-430` (no berry check).
  - PS: harvest.onResidual — "if (pokemon.hp && !pokemon.item && this.dex.items.get(pokemon.lastItem).isBerry) {"
  - fix: require held_item_id to end in "-berry".
  - FIXED (Wave 7, git log "Harvest brings back Berries only"): harvest_active needs isBerryItem (PS isBerry, or a homebrew id ending in berry)

### healer
- no findings.

### heatproof
- no findings.

### heavy-metal
- [missing-handler] [low] Badge only; weight isn't doubled. Note no engine code reads weight at all (grep "weight" in src/engine = items.ts only), so weight-based moves (Heavy Slam, Low Kick…) are a moves-side gap too.
  - ours: abilities.ts:2959-2975.
  - PS: heavymetal.onModifyWeight — "return weighthg * 2;"
  - fix: a passive weight multiplier read by weight-based moves.
  - FIXED 3da6109

### honey-gather
- no findings (no battle effect in PS).

### hospitality
- [missing-handler] [low] Badge only; doesn't heal allies 1/4 on entry.
  - ours: abilities.ts:2993-3009.
  - PS: hospitality.onStart — "this.heal(ally.baseMaxhp / 4, ally, pokemon);"
  - fix: on_enter_field heal_percent 25 to allies except self.
  - FIXED (Wave 7, git log "Badge-only abilities")

### huge-power
- [missing-handler] [low] Not switched off by Gastro Acid/Neutralizing Gas (X8).
  - ours: abilities.ts:3010-3028.
  - PS: sim/pokemon.ts ignoringAbility() gates hugepower.onModifyAtk — "return this.chainModify(2);"
  - fix: X8.
  - FIXED (already: Wave 2 X8 isAbilitySuppressed; regression test Wave7Lows4.test.ts "Re-checked")

### hunger-switch
- [missing-handler] [low] Badge only; Morpeko doesn't alternate forms (Aura Wheel type).
  - ours: abilities.ts:3029-3045.
  - PS: hungerswitch.onResidual — "const targetForme = pokemon.species.name === 'Morpeko' ? 'Morpeko-Hangry' : 'Morpeko';"
  - fix: on_turn_end change_form toggle.
  - FIXED (Wave 7, git log "Illusion, Forecast": on_turn_end residual 29 change_form morpeko-hangry with the new `toggle`; Aura Wheel already followed the form)

### hustle
- [missing-handler] [med] The 0.8× accuracy penalty never applies: the accuracy multiplier is evaluated without the move in context, so `check_move_category Physical` is always false.
  - ours: abilities.ts:3072-3096; `turn/TurnMoveExecutor.ts:500` — `getCombatantAccuracyMultiplier(actor, session)`; `CombatantProperties.ts:1081` → getPassiveStatMultiplier(..., 'accuracy') with no move; `RuleEvaluator.ts:522-524` returns false without a move.
  - PS: hustle.onSourceModifyAccuracy — "if (move.category === 'Physical' && typeof accuracy === 'number') { return this.chainModify([3277, 4096]);"
  - fix: pass the move into the accuracy multiplier context.
  - FIXED 50177e7

### hydration
- [missing-handler] [low] Badge only; doesn't cure status in rain.
  - ours: abilities.ts:3098-3114.
  - PS: hydration.onResidual — "if (pokemon.status && ['raindance', 'primordialsea'].includes(pokemon.effectiveWeather())) {"
  - fix: on_turn_end cure_status any with check_weather rain.
  - FIXED (Wave 7, git log "Badge-only abilities")

### hyper-cutter
- [wrong-scope] [med] Blocks self-inflicted Attack drops (X6).
  - ours: abilities.ts:3115-3136.
  - PS: hypercutter.onTryBoost — "if (source && target === source) return;"
  - fix: X6.
  - FIXED 90d59d6

### ice-body
- [missing-handler] [med] Badge only; no 1/16 heal in hail/snow and no hail-damage immunity.
  - ours: abilities.ts:3137-3153.
  - PS: icebody.onWeather — "if (effect.id === 'hail' || effect.id === 'snowscape') { this.heal(target.baseMaxhp / 16);"; onImmunity — "if (type === 'hail') return false;"
  - fix: on_turn_end heal_percent 6.25 with check_weather hail; sandstorm_immune-style hail immunity.
  - FIXED 0a6f6b6

### ice-face
- [extra-behaviour] [med] The mask is restored at every form check (turn start and end) while hail/snow is up; PS restores it only when hail/snow starts or when Eiscue switches in during it.
  - ours: abilities.ts:3230-3261 (on_form_shift + check_weather Hail); `TurnResolver.ts:93,498` call applyActiveFormShifts each turn.
  - PS: iceface.onWeatherChange — "if (this.field.isWeather(['hail', 'snowscape']) && pokemon.species.id === 'eiscuenoice') {" (and onStart on switch-in)
  - fix: fire the revert on weather change / entry only (e.g. an on_weather_change event).
  - FIXED d5fc3d1 (on_weather_change, checked after every action and the residuals, + on_enter_field)

### ice-scales
- [wrong-scope] [low] Doubles Sp. Def instead of halving special-move damage, so special moves that target Defense (Psyshock, Psystrike) aren't halved; also not bypassed by Mold Breaker (X8).
  - ours: abilities.ts:3263-3281 (multiply_stat Sp. Def ×2).
  - PS: icescales.onSourceModifyDamage — "if (move.category === 'Special') { return this.chainModify(0.5);"
  - fix: multiply_damage 0.5 with check_is_target + check_move_category Special.
  - FIXED (Wave 7, git log "Mold Breaker gaps"): 0.5x Damage-step multiply_damage on special moves (owner Target), so Psyshock is halved and Mold Breaker skips it

### illuminate
- [missing-handler] [low] Badge only; Gen 9 Illuminate blocks accuracy drops and ignores the target's evasion.
  - ours: abilities.ts:3282-3298.
  - PS: illuminate.onTryBoost — "if (boost.accuracy && boost.accuracy < 0) { delete boost.accuracy;"; onModifyMove — "move.ignoreEvasion = true;"
  - fix: copy keen-eye's immunity + an ignore-evasion property.
  - FIXED 50177e7

### illusion
- [missing-handler] [low] Badge only; the engine's Illusion support needs `illusion_on_entry`, which the official data never provides.
  - ours: abilities.ts:3299-3315; `turn/TurnShared.ts:481` reads illusion_on_entry.
  - PS: illusion.onBeforeSwitchIn — "pokemon.illusion = possibleTarget;"
  - fix: add a passive illusion_on_entry action.
  - FIXED (Wave 7, git log "Illusion, Forecast": the official entry gives illusion_on_entry + cannot_be_copied; the disguise is the last healthy party member from the roster)

### immunity
- [extra-behaviour] [med] Also protects allies (X7).
  - ours: abilities.ts:3316-3337; CombatantProperties.ts:1542-1555.
  - PS: immunity.onSetStatus — "if (status.id !== 'psn' && status.id !== 'tox') return;"
  - fix: X7.
  - FIXED 6f9f60d (X7)

### imposter
- [missing-handler] [med] Doesn't copy the target's stat stages (or set copied moves to 5 PP); transforms into the first live foe rather than the one opposite.
  - ours: abilities.ts:3338-3365; `RuleEvaluator.ts:1108-1123`.
  - PS: sim/pokemon.ts transformInto — "for (boostName in pokemon.boosts) { this.boosts[boostName] = pokemon.boosts[boostName];" and "const pp = Math.min(5, move.pp);"
  - fix: copy stat_stages (and crit volatiles) in imposter_transform.
  - FIXED 64ed264 (stages, Focus Energy / Dragon Cheer / Laser Focus, 5 PP, foe opposite, fails on a fainted target)

### infiltrator
- [missing-handler] [med] Badge only; doesn't bypass Substitute, Reflect/Light Screen/Aurora Veil, Safeguard or Mist (grep `infiltrat` outside data = 0 hits).
  - ours: abilities.ts:3366-3382.
  - PS: infiltrator.onModifyMove — "move.infiltrates = true;"
  - fix: an `infiltrates` property checked by the substitute and screen code.
  - FIXED ccb6bdb (Substitute bypass via the infiltrates property. Screens must read infiltrates when they are added: Reflect / Light Screen / Aurora Veil / Safeguard / Mist aren't modelled yet, so there is nothing else to bypass)

### innards-out
- [missing-handler] [low] The damage ignores the attacker's Magic Guard.
  - ours: `RuleEvaluator.ts:1018-1024` damage_on_ko pushes damage directly (no magic_guard check, unlike deal_damage at 810).
  - PS: innardsout.onDamagingHit — "this.damage(target.getUndynamaxedHP(damage), source, target);" (non-move damage; magicguard.onDamage — "if (effect.effectType !== 'Move') { ... return false; }")
  - fix: apply the same magic_guard check as deal_damage.
  - FIXED (Wave 7, git log "Innards Out vs Magic Guard"): damage_on_ko skips an attacker with blocksIndirectDamage

### inner-focus
- [missing-handler] [high] The Intimidate block never fires (Intimidate's drop isn't tagged; see intimidate).
  - ours: abilities.ts:3420-3436 (immunity Ability Effects Intimidate → block_intimidate); `RuleEvaluator.ts:1273`.
  - PS: innerfocus.onTryBoost — "if (effect.name === 'Intimidate' && boost.atk) { delete boost.atk;"
  - fix: see intimidate.
  - FIXED cf44309 (Intimidate tagged; SwitchInAbilities.test.ts)
- [wrong-value] [low] Flinch immunity is stored as `flinch` but moves apply `Flinched`; canonStatus/aliasMap don't map them, so it wouldn't match. unsure: no engine code seems to act on a `Flinched` status at all (grep "flinch" in turn/ = 0 hits), so flinch itself may be unimplemented; settle with a Fake Out test.
  - ours: abilities.ts:3406-3418; `PokeApiTranslator.ts:86` ('Flinched'); `CombatantProperties.ts:502-505`.
  - PS: innerfocus.onTryAddVolatile — "if (status.id === 'flinch') return null;"
  - fix: canonicalise flinched→flinch.
  - FIXED 7daed81 (statusId canonicalises flinch/flinched)

### insomnia
- [extra-behaviour] [med] Also protects allies (X7). Yawn is not blocked (PS blocks it). unsure how Yawn is modelled.
  - ours: abilities.ts:3438-3455.
  - PS: insomnia.onTryAddVolatile — "if (status.id === 'yawn') {"
  - fix: X7.
  - FIXED 6f9f60d (X7)

### intimidate
- [missing-handler] [high] The drop isn't tagged as Intimidate (no `source: 'intimidate'` on modify_stat), so evaluateStatStageReduction never runs the Intimidate path: Inner Focus, Oblivious, Own Tempo and Scrappy don't block it, and Guard Dog doesn't reverse it. (Rattled is outside this slice.)
  - ours: abilities.ts:3474-3488 (modify_stat all_enemies Attack −1, no source); `RuleEvaluator.ts:1273` (`mod.source === 'intimidate'`).
  - PS: innerfocus/oblivious/owntempo/scrappy.onTryBoost — "if (effect.name === 'Intimidate' && boost.atk) {"
  - fix: add `"source": "intimidate"` to the modify_stat parameters.
  - FIXED cf44309 (source 'intimidate')
- [missing-handler] [high] Doesn't fire for leads or replacements (X1).
  - ours: abilities.ts:3456-3489.
  - PS: intimidate.onStart — "this.boost({ atk: -1 }, target, pokemon, null, true);"
  - fix: X1.
  - FIXED cf44309
- [missing-handler] [low] Pokémon behind a Substitute are still intimidated.
  - ours: abilities.ts:3474-3488.
  - PS: intimidate.onStart — "if (target.volatiles['substitute']) { this.add('-immune', target);"
  - fix: skip targets with substitute_hp > 0.
  - FIXED (Wave 7, git log "Intimidate vs a Substitute"): an intimidate-source drop skips a Substitute holder (Adrenaline Orb doesn't react); homebrew picks 'Counts as Intimidate' on modify_stat

### intrepid-sword
- [wrong-scope] [med] Boosts on every entry; Gen 9 PS boosts once per battle.
  - ours: abilities.ts:3490-3514.
  - PS: intrepidsword.onStart — "if (pokemon.swordBoost) return; pokemon.swordBoost = true;"
  - fix: `once: true`.
  - FIXED d240387

### iron-barbs
- [wrong-scope] [med] No recoil when the Iron Barbs holder is KO'd by the hit, and contact = physical (X3).
  - ours: `turn/TurnMoveExecutor.ts:847-850` (`dmg > 0 && target.current_hp > 0 && ...` and `isPhysical`).
  - PS: ironbarbs.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target, true)) { this.damage(source.baseMaxhp / 8, source, target);" (no holder-HP check)
  - fix: drop the target HP check; use the contact flag.
  - FIXED 87557c8 (shared contact-recoil path: contact flag, fires when the holder faints, not breakable)
- [missing-handler] [med] The attacker's Magic Guard doesn't prevent the recoil.
  - ours: `turn/TurnMoveExecutor.ts:846-861` (no magic_guard check).
  - PS: magicguard.onDamage — "if (effect.effectType !== 'Move') { ... return false; }"
  - fix: skip recoil when the attacker has magic_guard.
  - FIXED 8f06d96

### iron-fist
- [missing-handler] [high] Never triggers: official moves have no `punch` flag and moveGroups.json has no punch list (X3).
  - ours: abilities.ts:3547-3575 (check_move_flag punch).
  - PS: ironfist.onBasePower — "if (move.flags['punch']) {"
  - fix: X3 or a moveGroups `punch` list.
  - FIXED 87557c8 (test 342ac76)

### justified
- no findings.

### keen-eye
- [wrong-scope] [med] Blocks self-inflicted accuracy drops (X6).
  - ours: abilities.ts:3605-3628.
  - PS: keeneye.onTryBoost — "if (source && target === source) return;"
  - fix: X6.
  - FIXED 90d59d6
- [missing-handler] [low] Doesn't ignore the target's evasion boosts.
  - ours: abilities.ts:3605-3628.
  - PS: keeneye.onModifyMove — "move.ignoreEvasion = true;"
  - fix: an ignore-evasion property read by the accuracy calc.
  - FIXED 50177e7

### klutz
- [missing-handler] [med] Badge only; the holder's item still works (Life Orb, Choice items, berries…).
  - ours: abilities.ts:3629-3645; no `klutz` reference in engine code.
  - PS: sim/pokemon.ts ignoringItem — "return !this.getItem().ignoreKlutz && this.hasAbility('klutz');"
  - fix: a `suppress_own_item` passive property honoured wherever items are read (like isMagicRoomActive).
  - FIXED a3d9bdc (Fling is not modelled)

### leaf-guard
- [missing-handler] [low] Badge only; no status immunity in sun.
  - ours: abilities.ts:3646-3662.
  - PS: leafguard.onSetStatus — "if (['sunnyday', 'desolateland'].includes(target.effectiveWeather())) {"
  - fix: passive block_status all with check_weather sun.
  - FIXED (Wave 7, git log "Badge-only abilities")

### levitate
- [missing-handler] [high] Ground moves still hit a non-Flying Levitate Pokémon (Gengar, Rotom, Bronzong, Hydreigon…). The type multiplier comes from the type chart only (preview `getTypeMultiplier(move.type, target.types)`), getMoveTypeMultiplier only uses Levitate to *un*-immune grounded Flying types, and evaluateTypeInterception doesn't look at levitate_ground_immune. By inspection; no test covers Levitate vs a Ground attack.
  - ours: abilities.ts:3663-3681; `TurnPreviewCalculator.ts:304`; `turn/TurnMoveExecutor.ts:45-53, 608-632`; `CombatantProperties.ts:1239-1249` (isCombatantLevitating only used for grounded checks).
  - PS: sim/pokemon.ts runImmunity — "const notImmune = type === 'Ground' ? this.isGrounded(negateImmunity) :"; isGrounded — "if (this.hasAbility(['levitate', 'eelevate']) && !this.battle.suppressingAbility(this)) return null;"
  - fix: in getMoveTypeMultiplier return 0 for Ground when isCombatantLevitating(target) and the attacker doesn't bypass abilities.
  - FIXED 70ce3aa (executor getMoveTypeMultiplier: Levitate blocks Ground unless broken; the turn preview still shows damage)

### libero
- no findings.

### light-metal
- [missing-handler] [low] Badge only; weight not halved (see heavy-metal).
  - ours: abilities.ts:3699-3715.
  - PS: lightmetal.onModifyWeight — "return this.trunc(weighthg / 2);"
  - fix: as heavy-metal.
  - FIXED 3da6109

### lightning-rod
- [missing-handler] [med] The +1 Sp. Atk never happens: it's a `passive` rule with modify_stat, and passive rules are only read for properties, never executed.
  - ours: abilities.ts:3735-3757; modify_stat only runs in evaluateRuleBlock for event rules (`RuleEvaluator.ts:857`); absorption at `turn/TurnMoveExecutor.ts:610-632` doesn't apply stat changes.
  - PS: lightningrod.onTryHit — "if (!this.boost({ spa: 1 })) {"
  - fix: an absorb effect "Boost Sp. Atk" (or an on_hit_taken Blocked rule) that raises Sp. Atk.
  - FIXED 58d983d
- [missing-handler] [med] No redirection of single-target Electric moves in doubles.
  - ours: absent (lightning-rod not referenced in engine code).
  - PS: lightningrod.onAnyRedirectTarget — "return this.effectState.target;"
  - fix: a redirect property checked when resolving targets.
  - FIXED 58d983d (findMoveRedirector; with several rods the first active one wins, not PS speed order)

### limber
- [extra-behaviour] [med] Also protects allies (X7).
  - ours: abilities.ts:3759-3780.
  - PS: limber.onSetStatus — "if (status.id !== 'par') return;"
  - fix: X7.
  - FIXED 6f9f60d (X7)

### lingering-aroma
- [missing-handler] [low] Badge only; contact doesn't overwrite the attacker's ability.
  - ours: abilities.ts:3781-3797.
  - PS: lingeringaroma.onDamagingHit — "source.setAbility('lingeringaroma', target);"
  - fix: an on_attack_hit (owner Target) set-ability action.
  - FIXED 33e6b89

### liquid-ooze
- [missing-handler] [med] Badge only; draining moves, Leech Seed and Strength Sap heal the user instead of hurting it.
  - ours: abilities.ts:3798-3814.
  - PS: liquidooze.onSourceTryHeal — "const canOoze = ['drain', 'leechseed', 'strengthsap']; if (canOoze.includes(effect.id)) { this.damage(damage); return 0;"
  - fix: an "invert drain heal" property checked in restore_hp (Percent of Damage Dealt) and Leech Seed.
  - FIXED 8d15e35 (Strength Sap is not modelled)

### liquid-voice
- [missing-handler] [low] Badge only; sound moves stay their own type.
  - ours: abilities.ts:3815-3831.
  - PS: liquidvoice.onModifyType — "if (move.flags['sound'] && !pokemon.volatiles['dynamax']) { move.type = 'Water';"
  - fix: convert_move_type gated on the sound flag (moveGroups sound list exists).
  - FIXED (Wave 7, git log "Badge-only abilities 2": convert_move_type any -> water for sound moves)

### long-reach
- [missing-handler] [low] Badge only; its moves still count as contact.
  - ours: abilities.ts:3832-3848.
  - PS: longreach.onModifyMove — "delete move.flags['contact'];"
  - fix: a "no contact" property read by check_move_flag contact.
  - FIXED 8f06d96 (prevents_contact, read by makesContact and check_move_flag contact on a hit)

## Missing entries (standard PS abilities a–l we don't have)

### embodyaspectcornerstone / embodyaspecthearthflame / embodyaspectteal / embodyaspectwellspring
- [missing-entry] [low] No entries (DOCS/abilities_backlog.json is empty, so not backlogged). They only act when Ogerpon is Terastallized, which the engine doesn't model.
  - ours: absent.
  - PS: embodyaspectcornerstone.onStart — "if (pokemon.baseSpecies.name === 'Ogerpon-Cornerstone-Tera' && pokemon.terastallized && ... this.boost({ def: 1 }, pokemon);" (hearthflame: atk, teal: spe, wellspring: spd)
  - fix: add entries once Tera exists (on_enter_field +1, once).
  - FIXED 75353e4 (Ogerpon's signature Terastallization: the four Embody Aspect entries; re-checked in Wave 7)

## Summary

Checked 134 / 134 entries in the slice: all 130 standard a–l abilities we have (`dragonize` skipped as PS "Future") plus the 4 standard a–l PS abilities we lack. Findings: 132 (high 25, med 53, low 54). All by inspection; nothing was run.
  - FIXED 75353e4

### High (fix first)
1. **intimidate**: the drop has no `source: 'intimidate'`, so Inner Focus/Oblivious/Own Tempo/Scrappy never block it and Guard Dog never reverses it (also listed under inner-focus, guard-dog).
2. **X1**: switch-in abilities never run for leads or post-faint replacements (Intimidate, Download, weather/terrain setters, Frisk, Imposter…).
3. **levitate**: Ground moves still hit non-Flying Levitate Pokémon; nothing in the resolver applies levitate_ground_immune to type effectiveness.
4. **flash-fire**: the absorb sets `powered_up_by_fire` but nothing reads it, so there is never a 1.5× boost.
5. **X2** (drizzle, drought, electric-surge, grassy-surge, hadron-engine, delta-stream, desolate-land): weather/terrain is re-set every turn by an on_turn_start rule; no 5-turn duration exists.
6. **X3**: official moves have no flags or priority (PokeAPI has no flags; `priority` isn't copied). As a result armor-tail and dazzling never trigger, iron-fist never triggers, contact means "physical", and dancer and bulletproof rely on name guesses.
7. **X4 scoping** (aerilate, galvanize, blaze, dragons-maw, dry-skin, filter, fluffy): passive damage rules lack check_is_attacker/check_is_target, so they change other Pokémon's damage. Examples: Filter weakens its holder's own super-effective hits, Fluffy halves its own contact moves, and Blaze powers up a foe's Fire move into the Blaze user.
8. **armor-tail / dazzling**: never trigger (priority 0) and aren't bypassed by Mold Breaker.
9. **iron-fist**: never triggers (no punch flag).
10. **guard-dog / inner-focus**: Intimidate interaction dead (see 1).

### Notable med
- X5 (check_weather ignores Cloud Nine/Air Lock), X6 (Clear Body-type immunities block self-inflicted drops), X7 (ally status immunities protect the whole side), X8 (multiply_stat ignores ability suppression and Mold Breaker).
- battery boosts physical moves too; battle-bond uses the Gen 7 transformation instead of Gen 9's +1/+1/+1; commander boosts Tatsugiri itself; damp blocks Final Gambit/Healing Wish/Memento…; dauntless-shield and intrepid-sword aren't once per battle.
- download, early-bird, klutz, infiltrator, liquid-ooze, ice-body are badge-only (no effect); hadron-engine lacks its Sp. Atk boost; lightning-rod never gives +1 Sp. Atk and doesn't redirect; hustle's accuracy penalty never applies.
- cute-charm has no gender check; imposter doesn't copy stat stages; ice-face restores every turn in snow; iron-barbs doesn't fire when its holder faints and ignores Magic Guard; defiant/competitive don't fire on Gooey/Cotton Down/Sticky Web drops; as-one doesn't actually stop berries.

### Unchecked / uncertain
- comatose: only checked for the obvious handlers; the existing DOCS/ability_issues.md notes weren't re-verified.
- Several items are tagged `unsure` inline (aroma-veil vs Mold Breaker, emergency-exit on residual damage, inner-focus flinch naming, insomnia vs Yawn). Each says what would settle it.
