CHECKED: 240 entries, FINDINGS: 83 (12 high / 39 med / 32 low) + 86 missing item ids

# PS parity audit: held items, statuses/volatiles, weather/terrain/rooms, entry hazards

Read-only, by inspection. App = `~/Projects/pokemon-dnd-app` (main). PS = `~/Projects/reference/pokemon-showdown` (Gen 9 base `data/`).
Known gaps in DOCS/SHOWDOWN_REFERENCE.md are not repeated (damage-step placement of item/ability multipliers, bystander passive multipliers, confusion length, Life Orb/Shell Bell per hit, King's Rock/Razor Fang secondaries).

Engine facts these findings rely on (all by inspection):
- Rule conditions: same `group` = AND, groups OR'd, ungrouped = group 0 (src/engine/rules/RuleEvaluator.ts:666-671).
- `check_species` is an exact `species_id` match (RuleEvaluator.ts:356-360), so forms don't match their base species.
- Status matching uses `STATUS_ALIASES` (src/engine/rules/ruleHelpers.ts:57-62): paralysis/sleep/poison/confusion only. No burn<->burned, freeze<->frozen, poison<->badly poisoned, attract<->infatuated aliases.
- Crit chance is always `BASE_CRIT_CHANCE` (src/engine/turn/TurnMoveExecutor.ts:637-641). No crit-stage system exists anywhere in src/engine.
- These item actions are read by nothing outside items.ts (grep, excluding tests): `quick_claw_priority`, `focus_critical_rate`, `boost_critical_stage`, `moves_first_in_bracket`. They aren't in RuleDictionary.ts either.
- Klutz (src/engine/data/abilities.ts:3629) only shows a badge. Item suppression only checks Magic Room (src/engine/CombatantProperties.ts:362-380, 463-464).
- End of turn is per-Pokémon in speed order: perish, then ALL item on_turn_end rules, then weather, terrain, abilities, then status damage (src/engine/TurnResolver.ts:268-470).
  - FIXED 10ea375 (one global residual list: order, speed, sub-order; data/residualOrder.ts)

## Items (src/engine/data/items.ts)

### adamant-orb
- [wrong-scope] [med] Any holder (not just Dialga) gets 1.2x on Dragon moves. The species check is only in group 0, with Steel.
  - ours: items.ts:125-136. Conditions are `check_species dialga` (group 0), `steel` (group 0), `dragon` (group 1), and groups are OR'd (RuleEvaluator.ts:666-671).
  - PS: data/items.ts adamantorb.onBasePower: "if (user.baseSpecies.num === 483 && (move.type === 'Steel' || move.type === 'Dragon'))"
  - fix: put the species check in both groups (group 0 and group 1).
  - FIXED 39a54a6
- [wrong-scope] [low] Dialga-Origin isn't matched (exact species_id). PS uses baseSpecies.num.
  - ours: items.ts:129 `species_id: "dialga"`, exact match at RuleEvaluator.ts:359.
  - PS: same line as above (`user.baseSpecies.num === 483`).
  - fix: match on base species (or list the forms).
  - FIXED (Wave 7, git log "Items: Leppa"): already (check_species include_forms); regression test

### lustrous-orb
- [wrong-scope] [med] Any holder gets 1.2x on Dragon moves. Same grouping bug as Adamant Orb.
  - ours: items.ts:138-149.
  - PS: data/items.ts lustrousorb.onBasePower: "if (user.baseSpecies.num === 484 && (move.type === 'Water' || move.type === 'Dragon'))"
  - fix: put the Palkia check in both groups.
  - FIXED 39a54a6

### soul-dew
- [wrong-scope] [med] Latios only gets the Psychic boost and Latias only gets the Dragon boost. Groups pair latios with psychic (group 0) and latias with dragon (group 1).
  - ours: items.ts:151-164.
  - PS: data/items.ts souldew.onBasePower: "(user.baseSpecies.num === 380 || user.baseSpecies.num === 381) && (move.type === 'Psychic' || move.type === 'Dragon')"
  - fix: use 4 groups (each species x each type), or one comma list `check_move_type value: "psychic,dragon"` plus a species OR.
  - FIXED 39a54a6

### plates / type boosters / incenses (16 plates, 17 boosters, 5 incenses)
- No findings. All 38 match PS (1.2x = [4915,4096], same type each). Their BasePower placement is a known gap.

### choice-band / choice-specs / choice-scarf
- No findings (1.5x and lock both match; Dynamax n/a).

### loaded-dice
- [missing-handler] [low] Only the 2-5 hit minimum is modelled. PS also makes 10-hit moves (Population Bomb) roll 4-10 hits, and drops per-hit accuracy (Triple Axel/Triple Kick).
  - ours: items.ts:241-249 (`multi_hit_min 4`), read at src/engine/battleSetup.ts:205-207.
  - PS: sim/battle-actions.ts hitStepMoveHitLoop: "if (targetHits === 10 && pokemon.hasItem('loadeddice')) targetHits -= this.battle.random(7);". data/items.ts loadeddice.onModifyMove: "if (move.multiaccuracy) { delete move.multiaccuracy;"
  - fix: add a 10-hit floor of 4 and skip multiaccuracy re-checks for the holder.
  - PARTLY f96fffd: Population Bomb 4-10 done; multiaccuracy not modelled (one accuracy roll per move)
  - FIXED (already e97dbdd, Wave 5): Loaded Dice / Skill Link drop the per-hit re-roll (multi_hit_min / multi_hit_max); regression test Wave7Lows4.test.ts

### light-ball
- [wrong-scope] [low] Pikachu forms (caps, etc.) aren't matched because the species_id match is exact.
  - ours: items.ts:250-261.
  - PS: data/items.ts lightball.onModifyAtk: "if (pokemon.baseSpecies.baseSpecies === 'Pikachu')"
  - fix: base-species match.
  - FIXED 39a54a6

### thick-club
- [wrong-scope] [med] Alolan Marowak (the usual Thick Club user) gets no boost, because `marowak-alola` != `marowak`.
  - ours: items.ts:262-273, exact match at RuleEvaluator.ts:359.
  - PS: data/items.ts thickclub.onModifyAtk: "if (pokemon.baseSpecies.baseSpecies === 'Cubone' || pokemon.baseSpecies.baseSpecies === 'Marowak')"
  - fix: base-species match.
  - FIXED 39a54a6

### metal-powder / quick-powder
- [missing-handler] [low] No `!pokemon.transformed` check. A Ditto that has transformed still gets 2x.
  - ours: items.ts:274-295 (species check only).
  - PS: data/items.ts metalpowder.onModifyDef: "if (pokemon.species.name === 'Ditto' && !pokemon.transformed)" (quickpowder.onModifySpe is the same).
  - fix: add a not-transformed condition.
  - FIXED (Wave 7, git log "Metal Powder": check_combatant_field transformed False)

### aguav-berry / figy-berry / iapapa-berry / mago-berry / wiki-berry
- [missing-handler] [med] No confusion when the holder's nature lowers the matching stat. All five use the same helper.
  - ours: items.ts:43-68 (pinchHpBerry), used at 298-302.
  - PS: data/items.ts figyberry.onEat: "this.heal(pokemon.baseMaxhp / 3); if (pokemon.getNature().minus === 'atk') { pokemon.addVolatile('confusion');" (Wiki: spa, Mago: spe, Aguav: spd, Iapapa: def.)
  - fix: give the helper a `stat` parameter and add `apply_status confused` when nature minus == stat.
  - FIXED 17a4236 (check_nature_lowers; confusion goes through the normal immunities, e.g. Own Tempo)

### liechi / ganlon / petaya / apicot / salac berries
- No findings (+1, or +2 with Ripen, at 1/4 HP; Gluttony is handled at TurnShared.ts:226-231).

### lansat-berry
- [missing-handler] [med] Does nothing. Its `focus_critical_rate` action is read by no code, and crit stages don't exist.
  - ours: items.ts:309-320. The action has 0 references outside items.ts; crit is always BASE_CRIT_CHANCE (TurnMoveExecutor.ts:637-641).
  - PS: data/items.ts lansatberry.onEat: "pokemon.addVolatile('focusenergy');" (focusenergy = crit ratio +2).
  - fix: implement crit stages (crit ratio table) and a focus-energy volatile.
  - FIXED f75f024 (applies the Focus Energy volatile, +2 crit stages)

### starf-berry
- [wrong-value] [med] Always gives +2 Attack. PS raises a random stat (not acc/eva, and not one already at +6) by 2, and Ripen doubles it to +4.
  - ours: items.ts:321-333.
  - PS: data/items.ts starfberry.onEat: "const randomStat = this.sample(stats); ... boost[randomStat] = 2;"
  - fix: a DM `rollFor` pick among atk/def/spa/spd/spe, +2 (+4 with Ripen).
  - FIXED d3a363e (boost_random_stat: the DM picks among stats below +6; +4 with Ripen)

### rawst-berry
- [wrong-value] [high] Never cures a burn from a move or ability. The condition looks for "burn", but those burns are stored as "Burned" and there's no burn<->burned alias. Only Flame Orb's "burn" matches.
  - ours: items.ts:339 (statusCuringBerry("burn")); ruleHelpers.ts:57-68 aliases; PokeApiTranslator.ts:30 stores 'Burned'.
  - PS: data/items.ts rawstberry.onUpdate: "if (pokemon.status === 'brn') { pokemon.eatItem();"
  - fix: add `burn: 'burned', burned: 'burn'` (and freeze/frozen) to STATUS_ALIASES.
  - FIXED 54d4a0a (ruleHelpers statusMatches: every spelling)

### aspear-berry
- [wrong-value] [high] Never cures freeze. It looks for "freeze", but freeze is stored as "Frozen" and there's no alias.
  - ours: items.ts:340; PokeApiTranslator.ts:31 stores 'Frozen'.
  - PS: data/items.ts aspearberry.onUpdate: "if (pokemon.status === 'frz') { pokemon.eatItem();"
  - fix: same alias fix as Rawst.
  - FIXED 54d4a0a

### pecha-berry
- [wrong-value] [med] Doesn't cure bad poison. "poison" only matches "poisoned".
  - ours: items.ts:338; ruleHelpers.ts:60.
  - PS: data/items.ts pechaberry.onUpdate: "if (pokemon.status === 'psn' || pokemon.status === 'tox')"
  - fix: check `poison,badly poisoned` (or an alias group).
  - FIXED 54d4a0a (expecting poison matches bad poison)

### chesto / cheri / pecha / rawst / aspear / persim / lum (timing)
- [wrong-scope] [med] Status berries only check at the start of the next turn (`on_turn_start`). PS eats them immediately (onUpdate). So the status acts once before the cure: burn/poison chip, a full-paralysis roll, a sleep turn.
  - ours: items.ts:99-110 and 342-354 (`on_turn_start`), run at TurnResolver.ts:114-119.
  - PS: data/items.ts cheriberry.onUpdate: "if (pokemon.status === 'par') { pokemon.eatItem();". lumberry.onAfterSetStatus: "pokemon.eatItem();"
  - fix: run status-berry rules right after a status is applied (and at end of each action).
  - FIXED 1a199cf (on_update event after every action and after the residuals; per hit inside a multi-hit move is not modelled)
- [missing-handler] [low] Unnerve/As One don't block these berries. The Unnerve check only exists on the HP-drop path.
  - ours: Unnerve check only at src/engine/turn/TurnShared.ts:213-221; the TurnResolver.ts:114-119 on_turn_start item rules have none.
  - PS: data/abilities.ts unnerve.onFoeTryEatItem: "return !this.effectState.unnerved;"
  - FIXED 1a199cf
  - fix: check block_berry_consumption before running any berry rule.

### lum-berry
- [extra-behaviour] [med] It cures EVERY status condition, volatiles included (Substitute, disable, charge/recharge state, semi-invulnerable, etc.). `cure_status any` empties `status_conditions`.
  - ours: items.ts:350 `status_name: "any"`, RuleEvaluator.ts:925-928 (`statusToCure === 'any' ? []`).
  - PS: data/items.ts lumberry.onEat: "pokemon.cureStatus(); pokemon.removeVolatile('confusion');"
  - fix: cure the major status + confusion only.
  - FIXED 54d4a0a (cure_status major + confusion)

### leppa-berry
- [missing-handler] [low] Empty rule; PP isn't restored.
  - ours: items.ts:355-361 (`actions: []`).
  - PS: data/items.ts leppaberry.onEat: "const addedPP = pokemon.hasAbility('ripen') ? 20 : 10;"
  - fix: restore 10 PP to the first 0-PP move, if PP is tracked; otherwise document it as n/a.
  - FIXED (Wave 7, git log "Items: Leppa"): on_update when a move is at 0 PP (condition check_move_out_of_pp): restore_pp amount 10 (20 with Ripen) to that move

### occa … roseli (17 resist berries) / chilan-berry
- [missing-handler] [low] No Substitute check. PS doesn't eat the berry, or halve damage, when the hit lands on a Substitute (unless the move bypasses it).
  - ours: items.ts:17-40 and 381-400.
  - PS: data/items.ts occaberry.onSourceModifyDamage: "const hitSub = target.volatiles['substitute'] && !move.flags['bypasssub'] ... if (hitSub) return;"
  - fix: add a "not behind substitute" condition.
  - FIXED (Wave 7, git log "Items: Leppa"): resistBerry(): condition check_hits_substitute False on the halving and the eating
- [missing-handler] [low] Ripen doesn't double the reduction (PS gives 0.25x).
  - ours: items.ts:17-40 (no ripen group).
  - PS: data/abilities.ts ripen.onSourceModifyDamage: "if (target.abilityState.berryWeaken) { ... return this.chainModify(0.5);"
  - fix: add a ripen_active group with 0.25.
  - FIXED (Wave 7, git log "Items: Leppa"): a Ripen rule multiplies by 0.25

### macho-brace / power-* (7 speed halvers)
- No value finding (0.5x). `ignoreKlutz: true` is moot until Klutz is implemented (see klutz note under Cross-cutting).

### focus-sash
- No findings (full HP, move damage only, consumed; TurnMoveExecutor.ts:659-713).
  - Rechecked Wave 4 (cd822ca): Mold Breaker no longer stops it; Sturdy now holds first and the Sash is kept

### focus-band
- [extra-behaviour] [med] It's consumed when it activates. PS Focus Band is reusable.
  - ours: items.ts:423-433. TurnMoveExecutor.ts:700-713 sets `held_item_consumed = true` for any item-based survive.
  - PS: data/items.ts focusband.onDamage: "if (this.randomChance(1, 10) && damage >= target.hp ...) { this.add(\"-activate\", target, \"item: Focus Band\"); return target.hp - 1;" (no useItem).
  - fix: only consume when the item rule says so (e.g. a `consume` flag on survive_fatal_hit, set for Sash only).
  - FIXED 0506c6c

### safety-goggles
- [missing-handler] [med] No weather-damage immunity. Only powder is blocked; sandstorm (and hail) still hurt the holder.
  - ours: items.ts:434-442 (`powder_immunity` only); sandstorm checks `sandstorm_immune` (fields.ts:35-41); hail checks nothing (fields.ts:94-103).
  - PS: data/items.ts safetygoggles.onImmunity: "if (type === 'sandstorm' || type === 'hail' || type === 'powder') return false;"
  - fix: add `sandstorm_immune` plus a hail immunity property to the item, and read it in the hail rule.
  - FIXED 0a6f6b6

### flame-orb / toxic-orb
- [wrong-scope] [med] The orb activates before status damage in the same end-of-turn pass, so the holder takes burn (1/16) or toxic (1/16) damage on the activation turn. In PS the orb is residual order 28, after burn (10) and poison (9), so there's no damage that turn.
  - ours: items.ts:443-464 (on_turn_end). TurnResolver.ts:349 runs item rules before status ticks at 450-470.
  - PS: data/items.ts flameorb: "onResidualOrder: 28, onResidualSubOrder: 3". data/conditions.ts brn: "onResidualOrder: 10".
  - fix: run orb rules after status residuals (honour residual order).
  - FIXED 10ea375 (Flame/Toxic Orb at 28.3, after brn 10 / tox 9)

### leftovers / black-sludge
- No value findings (1/16 heal; Sludge 1/8 damage to non-Poison). Order is covered under Cross-cutting.

### life-orb
- [missing-handler] [high] The 1.3x damage boost is missing. The item only deals the 10% recoil, and no engine code applies a Life Orb multiplier (grep: only comments in DamageCalculator.ts:217 and RuleEvaluator.ts:1347).
  - ours: items.ts:477-485 (deal_damage 10% only).
  - PS: data/items.ts lifeorb.onModifyDamage: "return this.chainModify([5324, 4096]);"
  - fix: add a passive `multiply_damage 5324/4096` rule, scoped to the holder's own attacks.
  - FIXED 5eec6d6 (onModifyDamage [5324, 4096] rule)
- [missing-handler] [low] Recoil isn't limited to damaging moves that hit someone else. A status move that triggers on_attack_hit could cost HP.
  - ours: items.ts:479-482 (no conditions).
  - PS: lifeorb.onAfterMoveSecondarySelf: "if (source && source !== target && move && move.category !== 'Status' && !source.forceSwitchFlag)"
  - fix: add `check_move_category Not Equal To status`.
  - FIXED 87557c8 (on_after_move, once per move, check_move_category not status)

### berry-juice
- No findings.

### bright-powder / lax-incense
- No findings. 1/(1.11) = 0.9009 vs PS [3686,4096] = 0.8999; same result after rounding in practice.

### expert-belt / muscle-band / wise-glasses
- No value findings (1.2 / 1.1 / 1.1).

### metronome
- [missing-handler] [med] Empty placeholder. PS boosts consecutive uses of the same move: 1.0, 1.2, 1.4, 1.6, 1.8, 2.0x.
  - ours: items.ts:571-577 (`actions: []`).
  - PS: data/items.ts metronome.condition.onModifyDamage: "const dmgMod = [4096, 4915, 5734, 6553, 7372, 8192];"
  - fix: track a consecutive-use counter per Pokémon and multiply damage by it.
  - FIXED 97a5d4d (move_streak + [user.move_streak]; a status move never 'connects', so it resets the streak: PS counts it, which only matters for a status move repeated before a damaging one, impossible since the streak needs the same move)

### quick-claw
- [missing-handler] [med] Does nothing: `quick_claw_priority` is read by no code.
  - ours: items.ts:578-586.
  - PS: data/items.ts quickclaw.onFractionalPriority: "if (priority <= 0 && this.randomChance(1, 5)) { ... return 0.1;"
  - fix: a 20% DM roll that, on success, moves the holder first in its priority bracket (not for priority > 0 moves).
  - FIXED 17bd635 (PS's `priority` there is the fractional priority so far, relayVar 0, not the move's: Quick Claw also works on priority moves, and not after Quick Draw fired)

### wide-lens
- No findings (1.1 accuracy).

### zoom-lens
- [wrong-scope] [med] It triggers when the holder is the slowest living Pokémon on the field, allies included, by raw stat. PS triggers when the target has already moved this turn (priority, Trick Room and the actual order all count).
  - ours: items.ts:596-606; check_is_last at RuleEvaluator.ts:610-615 (raw `stats.speed` compare against every combatant).
  - PS: data/items.ts zoomlens.onSourceModifyAccuracy: "if (typeof accuracy === 'number' && !this.queue.willMove(target))"
  - fix: base it on the turn queue (target already acted).
  - FIXED 50177e7 (modify_accuracy + check_will_move, PS queue.willMove)

### sticky-barb
- [missing-handler] [low] Doesn't move to an item-less attacker that makes contact.
  - ours: items.ts:607-615 (residual only).
  - PS: data/items.ts stickybarb.onHit: "if (source && source !== target && !source.item && move && this.checkMoveMakesContact(move, source, target)) { const barb = target.takeItem();"
  - fix: an on_hit_taken contact rule that transfers the item.
  - FIXED (Wave 7, git log "Items: Leppa"): on_attack_hit (owner Target) contact + item-less attacker: pickpocket_steal swap

### oran-berry / sitrus-berry
- [wrong-value] [low] They trigger at < 50% HP. PS triggers at <= 50% (exactly half HP eats it).
  - ours: items.ts:620, 631, 644, 655 (`operator: "Less Than"`).
  - PS: data/items.ts sitrusberry.onUpdate: "if (pokemon.hp <= pokemon.maxhp / 2) { pokemon.eatItem();"
  - fix: change to "Less Than or Equal To".
  - FIXED (Wave 7, git log "Pinch berries": check_hp_percent Less Than or Equal To 50)

### poke-ball … park-ball (27 balls)
- No findings (PS balls have no battle handlers; catching is out of scope).

### belue/bluk/cornn/durin/grepa/hondew/magost/nanab/nomel/pamtre/pinap/pomeg/qualot/rabuta/razz/spelon/tamato/watmel/wepear/kelpsy berries (20)
- No findings (PS `onEat: false`).

### rowap-berry / jaboca-berry
- No findings. Damage is 1/8 (1/4 with Ripen) of the attacker's max HP: hpAmount evaluates `[target.max_hp]` with t = the attacker (RuleEvaluator.ts:302-308, 808). Magic Guard is handled (810).

### rowap-berry-extra / sticky-barb-holder
- [extra-behaviour] [low] Invented ids with no PS entry. rowap-berry-extra duplicates Rowap; sticky-barb-holder is empty.
  - ours: items.ts:930-955 and 748.
  - PS: data/items.ts has no `rowapberryextra` or `stickybarbholder` key (only rowapberry, stickybarb).
  - fix: delete both.
  - FIXED (Wave 7, git log "Metal Powder": both ids deleted; the Held Items test uses rowap-berry)

### damp-rock / heat-rock / smooth-rock / icy-rock
- [missing-handler] [med] Empty, and weather has no duration at all (see Weather), so rocks can't extend it to 8 turns.
  - ours: items.ts:741-744 (empty); no weather duration anywhere (grep: no weather/terrain turn counter in src).
  - PS: data/conditions.ts raindance.durationCallback: "if (source?.hasItem('damprock')) { return 8; } return 5;" (sunnyday/heatrock, sandstorm/smoothrock, snowscape+hail/icyrock are the same).
  - fix: add weather turns (5, or 8 with the matching rock held by the setter).
  - FIXED 0f7329d (extend_field_duration 8; Terrain Extender added)

### light-clay
- [missing-handler] [low] Empty. PS extends Reflect/Light Screen/Aurora Veil to 8 turns. (Our screens' durations belong to the moves slice.)
  - ours: items.ts:745.
  - PS: data/moves.ts reflect.condition.durationCallback: "if (source?.hasItem('lightclay')) { return 8; }"
  - fix: give screens 5 turns, or 8 with Light Clay.
  - FIXED 3f7d17a (extend_field_duration field Side Condition, read by set_side_condition)

### destiny-knot
- [missing-handler] [low] Empty. PS infatuates the source back when the holder is infatuated.
  - ours: items.ts:746.
  - PS: data/items.ts destinyknot.onAttract: "if (!source.volatiles['attract']) source.addVolatile('attract', target);"
  - fix: mirror infatuation onto the source (once attract is implemented, see Volatiles).
  - FIXED (Wave 7, git log "Items: Leppa"): passive pass_status_back {status: attract}, read where statuses stick (like Synchronize)

### grip-claw
- [missing-handler] [low] Empty. Binding moves aren't implemented at all (see partiallytrapped).
  - ours: items.ts:747.
  - PS: data/conditions.ts partiallytrapped.durationCallback: "if (source?.hasItem('gripclaw')) return 8;"
  - fix: do it together with partiallytrapped.
  - FIXED 77cad30 (extend_status_duration: 8 turns, no roll)

### deep-sea-scale / deep-sea-tooth
- No findings.

### enigma-berry
- No findings.

### micle-berry
- [wrong-scope] [low] The accuracy boost applies while HP <= 25% for every move until the berry is consumed at end of turn. PS eats it at the residual and boosts only the holder's next move (a 2-turn volatile).
  - ours: items.ts:797-829.
  - PS: data/items.ts micleberry.onResidual: "if (pokemon.hp <= pokemon.maxhp / 4 ...) pokemon.eatItem();". condition.onSourceAccuracy: "source.removeVolatile('micleberry'); ... return this.chainModify([4915, 4096]);"
  - fix: on end-of-turn at <= 25%, consume and add a one-move 1.2x accuracy volatile.
  - FIXED (Wave 7, git log "Residual triggers"): eaten at the residual at <= 25% for a 'Micle Berry' volatile (StatusDurations micleberry turns 2, ends_after_move) with a 4915/4096 accuracy passive
- [extra-behaviour] [low] Ripen gives 1.4x accuracy. PS Ripen only doubles heals, boosts and resist-berry damage cuts, not Micle.
  - ours: items.ts:809-818.
  - PS: data/abilities.ts ripen (handlers are only onTryHeal, onChangeBoost, onSourceModifyDamage for berryWeaken).
  - fix: drop the Ripen group.
  - FIXED (Wave 7, git log "Residual triggers"): the Ripen rule is gone

### custap-berry
- [missing-handler] [med] Does nothing: `moves_first_in_bracket` is read by no code. It also consumes itself at end of turn without having acted.
  - ours: items.ts:830-851.
  - PS: data/items.ts custapberry.onFractionalPriority: "if (priority <= 0 && (pokemon.hp <= pokemon.maxhp / 4 ...)) { if (pokemon.eatItem()) { ... return 0.1;"
  - fix: when it activates, order the holder first in its bracket (priority <= 0) and consume it then.
  - FIXED 17bd635 (Gluttony 1/2 HP threshold not applied: passive conditions skip it)

### kee-berry / maranga-berry
- No findings (physical/special hit gives +1, or +2 with Ripen).

### power-herb
- No findings (engine: TurnMoveExecutor.ts:244-252).

### white-herb
- No value findings. It triggers on switch-in and on own stat drops; PS also re-checks after any move and at residual 29. Edge cases only, so not reported.

### mental-herb
- [extra-behaviour] [med] It cures confusion. PS Mental Herb doesn't.
  - ours: items.ts:985-986 and 996-997 (`confused`/`confusion`).
  - PS: data/items.ts mentalherb.onUpdate: "const conditions = ['attract', 'taunt', 'encore', 'torment', 'disable', 'healblock'];"
  - fix: remove confusion from both rules.
  - FIXED 54d4a0a
- [wrong-value] [low] The attract check looks for "attract", but infatuation is stored as "infatuated"/"infatuation" (statuses.ts:348, 369) and there's no alias. Disable is stored as "disabled" (RuleEvaluator.ts:1198), but the herb looks for "disable". So Mental Herb never cures either.
  - ours: items.ts:987-988, 998-999.
  - PS: same list as above.
  - fix: use the stored names (infatuated, disabled) or add aliases.
  - FIXED 54d4a0a (attract/infatuated, disable/disabled, heal block aliases)
- [wrong-scope] [low] Only checks at turn start and end. PS cures immediately (onUpdate).
  - ours: items.ts:981, 1007.
  - PS: mentalherb.onUpdate (above).
  - fix: run it after a volatile is applied.
  - FIXED (Wave 7, git log "Residual triggers"): one on_update rule (checked after every action)

### shed-shell
- No findings.

### shell-bell
- [extra-behaviour] [low] Big Root boosts Shell Bell healing, because draining_boost applies to every "Percent of Damage Dealt" heal. PS Big Root only covers drain, leechseed, ingrain, aquaring and strengthsap.
  - ours: items.ts:1049; RuleEvaluator.ts:835-845.
  - PS: data/items.ts bigroot.onTryHeal: "const heals = ['drain', 'leechseed', 'ingrain', 'aquaring', 'strengthsap'];"
  - fix: apply draining_boost only to drain-move heals (plus leech seed/ingrain/aqua ring once they exist).
  - FIXED f75f024 (draining_boost only on per-hit drain; Shell Bell is once per move on the total, truncated)

### lucky-punch / stick / razor-claw / scope-lens
- [missing-handler] [med] None of the four do anything. `focus_critical_rate` and `boost_critical_stage` are read by no code, and the engine has no crit stages.
  - ours: items.ts:1053-1075, 1087-1095, 1145-1153; crit roll is fixed at TurnMoveExecutor.ts:640.
  - PS: data/items.ts scopelens.onModifyCritRatio: "return critRatio + 1;". luckypunch.onModifyCritRatio: "return critRatio + 2;"
  - fix: implement crit ratio stages (PS table 1/24, 1/8, 1/2, 1) and have these items add +1/+2.
  - FIXED 87557c8 (getCritChance; Leek added)

### kings-rock / razor-fang
- Known gap (not treated as secondaries / no skip for moves that already flinch). Also see the flinch finding: the volatile they apply has no effect.

### lagging-tail / full-incense
- No findings (moves_last; holder stays last under Trick Room, as in PS's fractional priority).

### big-root
- See shell-bell. Multiplier 1.3 vs [5324,4096] matches.

### iron-ball
- No findings (grounding + 0.5x Speed; Ground vs Flying handled at TurnMoveExecutor.ts:43).


### Items: cross-cutting
- [missing-handler] [med] Klutz doesn't suppress the holder's item. Embargo doesn't either (the move has no actions: MoveMechanics.ts:2437).
  - ours: abilities.ts:3629-3660 (badge only); item rules are only skipped for Magic Room (CombatantProperties.ts:463-464, 583-644).
  - PS: data/abilities.ts klutz: "// Item suppression implemented in Pokemon.ignoringItem() within sim/pokemon.js". Items opt out via `ignoreKlutz: true` (e.g. data/items.ts machobrace).
  - fix: add a `suppress_own_item` property (Klutz, Embargo volatile) checked next to isMagicRoomActive, honouring an `ignore_klutz` flag on the EV items and Iron Ball.
  - FIXED a3d9bdc

### Missing PS held items with battle effects (missing-entry; none are in DOCS/items_backlog.json, which only lists items we already have)
Taken from PS data/items.ts entries that have an `on*` handler or an "implemented in…" note. Skipped: isNonstandard other than Past, Mega Stones, Z-Crystals, Poké Balls, Gen 2 "True Past" items, and Mail.
- Competitive / utility (29): abilityshield, absorbbulb, adrenalineorb, airballoon, assaultvest, bindingband, blunderpolicy, boosterenergy, cellbattery, clearamulet, covertcloak, ejectbutton, ejectpack, eviolite, floatstone, heavydutyboots, luminousmoss, mirrorherb, protectivepads, punchingglove, redcard, ringtarget, rockyhelmet, roomservice, snowball, terrainextender, throatspray, utilityumbrella, weaknesspolicy
- Terrain seeds (4): electricseed, grassyseed, mistyseed, psychicseed
- Type boosters (2): fairyfeather, pixieplate (our plate set has no Fairy plate)
- Signature / form items (12): adamantcrystal, lustrousglobe, griseouscore, griseousorb, cornerstonemask, hearthflamemask, wellspringmask, blueorb, redorb, rustedsword, rustedshield, leek (Sirfetch'd version of our `stick`)
- Gems (18): normalgem (standard in Gen 9) plus 17 Past gems: bug, dark, dragon, electric, fairy, fighting, fire, flying, ghost, grass, ground, ice, poison, psychic, rock, steel, water
- Memories (17, Past): one per type except Normal (Silvally / Multi-Attack)
- Drives (4, Past): burndrive, chilldrive, dousedrive, shockdrive (Genesect / Techno Blast)
- **Total missing: 86** (29 + 4 + 2 + 12 + 18 + 17 + 4). Highest impact: assaultvest, eviolite, rockyhelmet, heavydutyboots, airballoon, weaknesspolicy, boosterenergy, covertcloak, clearamulet, ejectbutton, redcard, throatspray.

## Statuses (src/engine/data/statuses.ts)

### burn / burned
- No value findings (1/16 residual; 0.5x physical with Guts and Facade exceptions). Order is covered under flame-orb and the residual-order item.

### poison / poisoned
- No findings (1/8; Poison Heal and Magic Guard handled).

### badly poisoned / bad_poison
- [wrong-value] [med] The toxic counter isn't reset on switch-out. `turns_active` persists, so a returning Pokémon resumes at its old n/16. PS resets the stage to 0 on switch-in.
  - ours: statuses.ts:140-187 (damage = max_hp * turns_active / 16); incremented at TurnResolver.ts:455-457. The switch-out code (TurnResolver.ts:214-217) only clears volatiles.
  - PS: data/conditions.ts tox.onSwitchIn: "this.effectState.stage = 0;"
  - fix: reset turns_active for badly poisoned on switch-out.
  - FIXED d15bcc4 (stage restarts on switch-in; clampIntRange(maxhp/16,1)*stage, cap 15)
- [wrong-value] [low] No cap at 15/16.
  - ours: statuses.ts:155.
  - PS: tox.onResidual: "if (this.effectState.stage < 15) { this.effectState.stage++;"
  - fix: min(turns_active, 15).
  - FIXED (Wave 7, already: min([status.turns_active], 15) in StatusMechanics; test in git log "Re-checked: Toxic cap")

### asleep / sleep
- [wrong-value] [high] Sleep uses an independent 33.3% wake roll every turn (unbounded length, Early Bird doubles the chance). PS rolls a 1-3 turn counter when sleep starts (startTime = random(2,5)), counts down before each move, and Early Bird decrements twice.
  - ours: statuses.ts:188-267; Early Bird at RuleEvaluator.ts:639-641.
  - PS: data/conditions.ts slp.onStart: "this.effectState.startTime = this.random(2, 5);". onBeforeMove: "pokemon.statusState.time--; if (pokemon.statusState.time <= 0) { pokemon.cureStatus();"
  - fix: roll the sleep length once when sleep is applied (a DM pick of 1/2/3) and count down in on_before_move.
  - FIXED af3ba3f (DM rolls 1-3 at infliction, statusTurns_slp_<id>; counts down before each move; Early Bird x2; Rest 2 turns)
- [missing-handler] [med] Sleep Talk and Snore can't be used while asleep. `skip_turn` blocks every move.
  - ours: statuses.ts:208-226.
  - PS: slp.onBeforeMove: "this.add('cant', pokemon, 'slp'); if (move.sleepUsable) { return; } return false;"
  - fix: skip skip_turn when the chosen move is in a `sleep_usable` move group (sleep-talk, snore).
  - PARTLY af3ba3f: sleepUsable moves get through sleep (Snore works); Sleep Talk calling a random move is still missing (Wave 4, call-another-move group)
  - FIXED 3fbb039 (Sleep Talk calls a table-rolled move of its own: call_own_move)

### frozen / freeze
- [missing-handler] [med] No thawing when hit by a damaging Fire move, and no self-thaw from defrost moves (Flame Wheel, Scald, Sacred Fire, Flare Blitz…). Grep finds no thaw logic outside the 20% roll.
  - ours: statuses.ts:268-347.
  - PS: data/conditions.ts frz.onDamagingHit: "if (move.type === 'Fire' && move.category !== 'Status' && move.id !== 'polarflare') { target.cureStatus();". frz.onBeforeMove: "if (move.flags['defrost'] ...) return;"
  - fix: thaw in the executor on a Fire hit or a thawsTarget move; skip the freeze check and cure when the user's move has the defrost flag.
  - FIXED fc5d503 (defrost / Fire hit / thawsTarget; Burn Up's non-Fire exception isn't needed: PS Burn Up has no defrost flag)

### paralyzed / paralysis
- [missing-handler] [low] The Speed halving ignores Quick Feet. A paralysed Quick Feet user ends up at 0.75x instead of 1.5x.
  - ours: turnOrder.ts:13-16 (always `speed * 0.5`).
  - PS: data/conditions.ts par.onModifySpe: "if (!pokemon.hasAbility('quickfeet')) { spe = Math.floor(spe * 50 / 100); }"
  - fix: skip the halving when the Pokémon has ignore_status_effect for paralysis speed (Quick Feet).
  - FIXED (already: turnOrder getEffectiveSpeed ignore_status_effect; regression test Wave7Lows4.test.ts "Re-checked")
- 25% full-paralysis chance matches.

### infatuated / infatuation
- [missing-handler] [low] Infatuation doesn't end when the source leaves the field.
  - ours: statuses.ts:348-389.
  - PS: data/moves.ts attract.condition.onBeforeMove: "if (this.effectState.source && !this.effectState.source.isActive && pokemon.volatiles['attract']) {"
  - fix: store the source id and drop infatuation when the source isn't active.
  - FIXED (Wave 7, git log "Volatiles: Nightmare"): ends_with_source is also checked before the move (TurnImmobilization + the preview), PS attract.condition.onUpdate
- 50% immobilise chance matches.
  - FIXED 2619741

### confused / confusion
- No new findings (33% self-hit matches; length is a known gap).
  - FIXED ea61ff2 (length: DM-rolled 2-5 counter at infliction, statusTurns_confusion_<id>)

### substitute
- [missing-handler] [med] Nothing bypasses the Substitute. Sound moves and Infiltrator still hit it, and it still blocks their statuses. The executor always redirects damage (TurnMoveExecutor.ts:719-730), and the status entry blocks every status from a non-attacker.
  - ours: statuses.ts:520-540; TurnMoveExecutor.ts:719-730.
  - PS: data/moves.ts substitute.condition.onTryPrimaryHit: "if (target === source || move.flags['bypasssub'] || move.infiltrates) { return; }"
  - fix: skip the sub redirect and status block for bypasssub (sound) moves and Infiltrator attackers.
  - FIXED ccb6bdb (bypasssub flag + infiltrates property)
- [wrong-scope] [low] Focus Sash, Sturdy and Focus Band are checked against the real HP before the Substitute redirect, so a Sash can be used up on a hit the Substitute absorbs.
  - ours: TurnMoveExecutor.ts:690-713 runs before 719.
  - PS: data/items.ts focussash.onDamage (only runs when the Pokémon itself takes damage; substitute damage doesn't call this.damage on the target).
  - fix: do the sub redirect before the survive check.
  - FIXED cd822ca (no survive check when the Substitute takes the hit)

### gastro-acid / core-enforcer
- No findings (suppress_ability).

### boss / raid-boss / ability-suppressed
- Homebrew, no PS counterpart. Not judged.

### flinch (missing entry)
- [missing-entry] [high] Flinch does nothing. Moves (PokeApiTranslator.ts:83-87) and King's Rock/Razor Fang (items.ts:1083, 1103) apply "Flinched", but StatusMechanics has no flinched/flinch entry, so on_before_move never skips. "flinched" also isn't in VOLATILE_STATUSES (only 'flinch', ruleHelpers.ts:76), so it's stored as a non-volatile. It then never clears, and it makes `check_status Any/No Status` think the Pokémon has a major status (e.g. Flame Orb's "No Status" check fails afterwards).
  - ours: absent in statuses.ts; RuleEvaluator.ts:1306-1310 stores is_volatile false.
  - PS: data/conditions.ts flinch: "duration: 1, onBeforeMovePriority: 8, onBeforeMove(pokemon) { this.add('cant', pokemon, 'flinch'); ... return false;"
  - fix: add a `flinched` status (skip_turn), mark it volatile, and clear it at end of turn. Steadfast's +1 Speed comes via an on-flinch event.
  - FIXED 7daed81 (one-turn volatile, before-move priority 8, on_flinch for Steadfast; Inner Focus / Covert Cloak)

### Other volatile conditions (missing-entry)
The moves have empty rule lists in MoveMechanics.ts, PokeApiTranslator.translateAilment (PokeApiTranslator.ts:27-37) maps only the 6 basic ailments, and StatusMechanics has no entries. So none of these conditions exist:
- [missing-entry] [high] leechseed (backlog): 1/8 drain each turn. PS moves.ts leechseed.condition: "const damage = this.damage(pokemon.baseMaxhp / 8, pokemon, target);". Ours: MoveMechanics.ts:1235 empty.
  - FIXED 77cad30
- [missing-entry] [high] partiallytrapped (bind/wrap/fire-spin/whirlpool/sand-tomb/magma-storm/infestation are in the backlog): 4-5 turns (7 with Grip Claw), 1/8 per turn (1/6 with Binding Band), traps the target. PS conditions.ts partiallytrapped: "this.effectState.boundDivisor = source.hasItem('bindingband') ? 6 : 8;" / "this.damage(pokemon.baseMaxhp / this.effectState.boundDivisor);". Ours: MoveMechanics.ts:1013 empty.
  - FIXED 77cad30 (DM rolls 4-5 turns, 1/8 (Binding Band 1/6), Grip Claw 8, traps while the binder is in, residual 13)
- [missing-entry] [high] taunt (backlog): 3 turns, blocks status moves. PS moves.ts taunt.condition: "duration: 3," / "if (move.category === 'Status' && move.id !== 'mefirst')". Ours: MoveMechanics.ts:1943 empty.
  - FIXED 77cad30 (3 turns, +1 if it already moved; status moves fail, before-move priority 5)
- [missing-entry] [med] encore (NOT in backlog): 3 turns, locked into the last move. PS moves.ts encore.condition: "duration: 3,". Ours: no MoveMechanics entry.
  - FIXED 77cad30 (3 turns, +1 if it already moved; overrides the chosen move; fails on failencore / no last move)
- [missing-entry] [med] disable (the move, NOT in backlog): 4 turns in PS. PS moves.ts disable.condition: "duration: 5," (counted from the user's turn). Ours: the `disable_move` action exists (RuleEvaluator.ts:1192-1199), but there's no duration or expiry and no `disable` MoveMechanics entry.
  - FIXED 77cad30 (5 turns, -1 if still to move; Cursed Body the same; the last move)
- [missing-entry] [med] torment (backlog). PS moves.ts torment.condition.onDisableMove. Ours: MoveMechanics.ts:1893 empty.
  - FIXED 77cad30 (no same move twice in a row; last_move_used)
- [missing-entry] [med] attract (backlog): the move never infatuates. PS moves.ts attract.condition: "if (this.randomChance(1, 2)) {". Ours: MoveMechanics.ts:1754 empty (only the status data exists).
  - FIXED 2619741 (Attract applies Infatuated from PS volatileStatus)
- [missing-entry] [med] curse, Ghost-type version (backlog): 1/4 per turn. PS moves.ts curse.condition: "this.damage(pokemon.baseMaxhp / 4);". Ours: MoveMechanics.ts:1655 empty.
  - FIXED 300cd2f (Ghost: trunc(maxhp/2) direct cost + curse volatile 1/4 at residual 12; non-Ghost boosts)
- [missing-entry] [med] perishsong (backlog): the move never applies the count. The tick exists at TurnResolver.ts:331-345, but only Perish Body feeds it. PS moves.ts perishsong.condition: "duration: 4,". Ours: MoveMechanics.ts:1698 empty.
  - FIXED 300cd2f (duration 4 on every active Pokémon without one, Soundproof spared; faints at 0; Perish Body shares it)
- [missing-entry] [med] yawn (backlog): sleep at the end of the next turn. PS moves.ts yawn.condition: "duration: 2,". Ours: MoveMechanics.ts:2034 empty.
  - FIXED 300cd2f (fails on statused / sleep-immune targets; sleeps at the end of the next turn)
- [missing-entry] [low] nightmare (NOT in backlog): 1/4 per turn while asleep. PS moves.ts nightmare.condition: "this.damage(pokemon.baseMaxhp / 4);".
  - FIXED (Wave 7, git log "Volatiles: Nightmare"): volatile with StatusDurations while_status slp (fails on an awake target, ends when it wakes; Comatose counts), on_turn_end 1/4
- [missing-entry] [low] healblock (backlog), embargo (backlog): 5 turns each. PS moves.ts healblock.condition / embargo.condition: "duration: 5,".
  - PARTLY a3d9bdc: embargo done; healblock left
  - FIXED ca4c27e (heal block status: block_healing + heal moves fail; 2 turns from Psychic Noise)
- [missing-entry] [low] ingrain, aquaring (backlog): 1/16 heal per turn. PS moves.ts ingrain.condition: "this.heal(pokemon.baseMaxhp / 16);".
  - FIXED (Wave 7, git log "Volatiles: Nightmare"): already (statuses.ts aqua ring / ingrain, Wave 6); regression test
- [missing-entry] [low] focusenergy (backlog): crit +2. PS moves.ts focusenergy.condition: "return critRatio + 2;" (needs crit stages).
  - FIXED 87557c8
- [missing-entry] [low] saltcure (NOT in backlog): 1/8 per turn, 1/4 for Water/Steel. PS moves.ts saltcure.condition: "this.damage(pokemon.baseMaxhp / (pokemon.hasType(['Water', 'Steel']) ? 4 : 8));".
  - FIXED (Wave 7, git log "Volatiles: Nightmare"): already (statuses.ts salt cure, Wave 6); regression test

### Residual (end-of-turn) order
- [wrong-scope] [med] Each Pokémon runs all of its effects in turn (speed order), in this fixed order: perish, items, weather, terrain, abilities, status. PS runs one global residual order across all Pokémon: weather 1, Leftovers/Black Sludge/Grassy heal 5, Leech Seed 8, poison 9, burn 10, ..., Perish Song 24 (onResidualOrder), orbs 28, White Herb 29. Visible effects: Perish Song KOs happen before Leftovers/status ticks; Leftovers heals before sandstorm damage; orbs tick on the same turn (see flame-orb); and one Pokémon's whole sequence finishes before the next starts.
  - ours: TurnResolver.ts:268-470.
  - PS: data/conditions.ts sandstorm "onFieldResidualOrder: 1"; data/items.ts leftovers "onResidualOrder: 5"; data/conditions.ts psn "onResidualOrder: 9", brn "onResidualOrder: 10"; data/items.ts flameorb "onResidualOrder: 28".
  - fix: collect residual handlers with an order number and run them field-wide in PS order.
  - FIXED 10ea375

## Weather, terrain, rooms (src/engine/data/fields.ts)

### all weathers / terrains / rooms (duration)
- [missing-handler] [high] Weather, terrain and rooms never expire. There's no turn counter anywhere (set_weather/set_terrain just write field_effects: RuleEvaluator.ts:894-907; no weather/terrain/room turn fields in src). PS: 5 turns, 8 with the matching rock or Terrain Extender, 7 for rooms with Persistent; primal weathers last until their source leaves.
  - ours: fields.ts (no duration data); RuleEvaluator.ts:894-907.
  - PS: data/conditions.ts sunnyday: "duration: 5, durationCallback(source, effect) { if (source?.hasItem('heatrock')) { return 8; }"; data/moves.ts trickroom.condition: "duration: 5,"; grassyterrain.condition: "duration: 5,".
  - fix: store turns_left with each field effect, decrement at end of turn, clear at 0.
  - PARTLY 0f7329d: 5 turns / 8 with rocks or Terrain Extender, residual-order countdown; Persistent (CAP) not modelled, and only one room at a time
  - FIXED 0f7329d (verified Wave 4: FieldDuration.test.ts covers 5/8 turns, setters on entry, weather wars, strong weathers ending with their holder; Persistent is CAP; rooms not coexisting is a separate gap)

### sandstorm
- No value findings (1/16 to non Rock/Ground/Steel; Rock Sp. Def 1.5x). Safety Goggles immunity is missing (see safety-goggles).

### hail
- [missing-handler] [low] Hail damage has no immunity hook other than Ice type. Overcoat, Safety Goggles, Ice Body and Snow Cloak holders still take damage (Magic Guard is handled by deal_damage).
  - ours: fields.ts:88-122.
  - PS: data/conditions.ts hail.onWeather: "this.damage(target.baseMaxhp / 16);". Immunity comes from onImmunity 'hail' (data/items.ts safetygoggles, data/abilities.ts overcoat "if (type === 'sandstorm' || type === 'hail' || type === 'powder') return false;").
  - fix: add a `hail_immune` property check, like sandstorm_immune.
  - FIXED (already 1c6e236: hail_immune; regression test Wave7Lows4.test.ts "Re-checked")

### snow
- No findings (Ice Def 1.5x; counts_as hail for move interactions, no damage). PS: snowscape.onModifyDef.

### sun / sunny day / sunny-day / sunshine
- [missing-handler] [med] Pokémon can still be frozen in sun. PS gives freeze immunity under sun and Desolate Land.
  - ours: fields.ts:165-263 (no status immunity).
  - PS: data/conditions.ts sunnyday.onImmunity: "if (type === 'frz') return false;"
  - fix: add a passive `block_status freeze` rule to sun (inherited via counts_as by harsh sunshine).
  - FIXED 4685067 (block_status freeze on sun, inherited by harsh sunshine; Utility Umbrella isn't modelled)
- [missing-handler] [low] Hydro Steam isn't boosted 1.5x in sun; it gets the Water 0.5x instead.
  - ours: fields.ts:189-211.
  - PS: sunnyday.onWeatherModifyDamage: "if (move.id === 'hydrosteam' && attacker.effectiveWeather() === 'sunnyday') { return this.chainModify(1.5);"
  - fix: exclude hydro-steam from the Water 0.5x rule and add a 1.5x rule for it.
  - FIXED (Wave 7, git log "Move power modifiers")

### harsh sunshine / heavy rain
- No findings (block damaging Water/Fire moves; counts_as sun/rain). Duration-until-source-leaves is covered by the duration item.

### rain / rain dance / rain-dance
- No findings.

### strong winds (Delta Stream), missing entry
- [missing-entry] [med] Delta Stream sets weather "Strong Winds" (abilities.ts:1493-1520), but there's no WeatherMechanics entry, so Flying types keep their weaknesses.
  - ours: absent in fields.ts.
  - PS: data/conditions.ts deltastream.onEffectiveness: "if (move && move.effectType === 'Move' && move.category !== 'Status' && type === 'Flying' && typeMod > 0) { ... return 0;"
  - fix: add a `strong winds` weather that neutralises super-effective hits on the Flying type.
  - FIXED a7f6fd7 (weather entry + neutralize_weakness action, per-type)

### grassy
- No value findings. Heal 1/16 for grounded Pokémon; EQ/Bulldoze/Magnitude 0.5x on grounded targets that aren't underground; Grass 5325/4096 for a grounded attacker. Residual order is covered above.

### electric
- No findings (Electric 5325/4096; blocks sleep for grounded). Yawn blocking is moot since yawn doesn't exist.

### psychic
- [missing-handler] [high] Psychic Terrain's priority block does nothing. Its `priority_immunity` action isn't in RuleDictionary.ts and no code reads it. The priority check (CombatantProperties.ts:1194-1235) only looks at on_before_move_execution blockMove results (Queenly Majesty-style abilities).
  - ours: fields.ts:633-654; grep `priority_immunity` in src/engine finds only fields.ts.
  - PS: data/moves.ts psychicterrain.condition.onTryHit: "if (target.isSemiInvulnerable() || target.isAlly(source)) return; if (!target.isGrounded()) {... return;} this.add('-activate', target, 'move: Psychic Terrain'); return null;"
  - fix: in isTargetImmuneToPriority, block moves with priority > 0 that target a grounded, non-ally, non-semi-invulnerable Pokémon while Psychic Terrain is up.
  - FIXED e665448 (terrainBlocksPriority reads priority_immunity; homebrew terrains too)

### misty
- No findings (Dragon 0.5x vs grounded; status_immunity_all for grounded, which also blocks confusion via isImmuneToStatus, CombatantProperties.ts:1534).

### trick room
- No findings beyond duration (speed order reversed; moves_last stays last).

### magic room
- No findings beyond duration (items suppressed).

### wonder room
- No findings beyond duration (Def/Sp. Def swap at DamageCalculator.ts:295-315).

### gravity (missing entry)
- [missing-entry] [med] (backlog) No Gravity pseudo-weather: no 5/3 accuracy, no grounding, no blocking of airborne moves. Iron Ball's code comment mentions Gravity (TurnMoveExecutor.ts:43), but nothing sets or reads it.
  - ours: absent in RoomMechanics; MoveMechanics.ts:2353 empty.
  - PS: data/moves.ts gravity.condition: "onModifyAccuracy(accuracy) { if (typeof accuracy !== 'number') return; return this.chainModify([6840, 4096]);"
  - fix: add a `gravity` room entry (grounds everyone, 6840/4096 accuracy, blocks Fly/Bounce/etc.).
  - FIXED b77d97f (a 5-turn field condition kept on both sides: 6840/4096 accuracy, is_grounded, flags.gravity moves fail, Fly / Bounce cancelled on start)

## Entry hazards (fields.ts HazardMechanics + engine)
Engine: hazards are stored as booleans `field_effects.{player,opponent}Hazards[name] = true` (TurnMoveExecutor.ts:873-881) and applied on switch-in (TurnShared.ts:524-538). No layers.

### stealth rock
- [wrong-value] [high] A flat 12.5% for every Pokémon. Rock-type effectiveness is ignored: PS deals 3.125% to 50% (x0.25 to x4 of 1/8).
  - ours: fields.ts:710-736 (`amount: "12.5"` Percent Max HP).
  - PS: data/moves.ts stealthrock.condition.onSwitchIn: "const typeMod = this.clampIntRange(pokemon.runEffectiveness(this.dex.getActiveMove('stealthrock')), -6, 6); this.damage(pokemon.maxhp * (2 ** typeMod) / 8);"
  - fix: multiply 1/8 by the Rock type multiplier vs the entrant's types.
  - FIXED f217a2a (deal_damage type_effectiveness: maxhp * 2^typeMod / 8)
- [missing-entry] [high] (backlog: stealth-rock) The Stealth Rock move never lays the hazard. Its MoveMechanics entry has no `scatter_hazard_move`, unlike spikes/toxic-spikes/sticky-web.
  - ours: MoveMechanics.ts:2726 (`actions: []`).
  - PS: data/moves.ts stealthrock: "sideCondition: 'stealthrock'"
  - fix: add `scatter_hazard_move { hazard: "Stealth Rock" }`.
  - FIXED f217a2a

### spikes
- [missing-handler] [med] No layers. It's always 1/8. PS: 1/8, 1/6, 1/4 for 1-3 layers.
  - ours: fields.ts:737-770; boolean storage at TurnMoveExecutor.ts:880.
  - PS: data/moves.ts spikes.condition: "const damageAmounts = [0, 3, 4, 6]; // 1/8, 1/6, 1/4" and onSideRestart "if (this.effectState.layers >= 3) return false;"
  - fix: store a layer count and scale the damage by it.
  - FIXED f217a2a (layer counts; [0,3,4,6]/24; a 4th use fails)

### toxic spikes
- [missing-handler] [med] No second layer (bad poison), and a grounded Poison type doesn't absorb (remove) them. The rule just skips Poison types.
  - ours: fields.ts:804-852 (always "Poisoned"; Poison/Steel are skipped).
  - PS: data/moves.ts toxicspikes.condition.onSwitchIn: "if (pokemon.hasType('Poison')) { ... pokemon.side.removeSideCondition('toxicspikes'); } ... else if (this.effectState.layers >= 2) { pokemon.trySetStatus('tox', ...)"
  - fix: store layers (max 2), apply badly poisoned at 2 layers, and have a grounded Poison entrant clear the hazard.
  - FIXED f217a2a (2 layers = bad poison; grounded Poison types absorb, even with Boots)

### sticky web
- No value findings (-1 Speed to grounded entrants).
- [wrong-scope] [low] The drop counts as self-inflicted, so Defiant/Competitive don't trigger. Hazard rules run with `attacker: inCombatant` (TurnShared.ts:535), so `isOpponentCaused = attacker.id !== t.id` is false (RuleEvaluator.ts:1262, 1294). PS credits the drop to the foe.
  - ours: fields.ts:771-803; TurnShared.ts:535.
  - PS: data/moves.ts stickyweb.condition.onSwitchIn: "this.boost({ spe: -1 }, pokemon, pokemon.side.foe.active[0], this.dex.getActiveMove('stickyweb'));"
  - fix: mark the hazard drop as opponent-caused.
  - FIXED (Wave 7, already: foeCaused since 4d58866; test in git log "Sticky Web")

### all hazards
- [missing-handler] [med] Heavy-Duty Boots doesn't exist, so nothing ignores hazards except abilities with `bypass_hazard` (TurnShared.ts:527).
  - ours: TurnShared.ts:524-538.
  - PS: data/moves.ts spikes.condition.onSwitchIn: "if (!pokemon.isGrounded() || pokemon.hasItem('heavydutyboots')) return;"
  - fix: add a heavy-duty-boots item with `bypass_hazard`.
  - FIXED f217a2a (heavy-duty-boots: bypass_hazard all)

## Summary

**Entries checked: 240 of 240 in the slice.**
- items.ts: 195 of 195. That's 166 non-ball entries plus 29 ids ending in "-ball" (27 Poké Balls, Light Ball and Iron Ball). The brief said "about 117"; the real count is 195.
- statuses.ts: 22 of 22.
- fields.ts: 23 of 23 (12 weathers, 4 terrains, 4 hazards, 3 rooms). The hazard engine was also checked (TurnShared.ts, TurnMoveExecutor.ts).
- Also checked: PS volatiles with no entry in our data (flinch plus 17 move conditions), and the residual order.

**Findings: 83 tagged** (12 high, 39 med, 32 low). By tag: 34 missing-handler, 19 missing-entry, 14 wrong-scope, 10 wrong-value, 6 extra-behaviour.

**Missing PS held items: 86 ids**, listed as one block, not tagged one by one.

### High
1. flinch: no status entry, so flinch never stops a move. "Flinched" is also stored as a permanent non-volatile, which breaks later "No Status" checks (Flame Orb etc.).
2. life-orb: no 1.3x damage boost (recoil only).
3. stealth rock: flat 12.5%, ignores Rock effectiveness (PS 1/32 to 1/2).
4. stealth rock: the move never lays the hazard (empty MoveMechanics entry; backlog).
5. weather / terrain / rooms: never expire (no 5/8-turn duration). Rocks, Terrain Extender and Persistent can't work.
6. psychic terrain: the priority block is inert (`priority_immunity` is read by nothing).
7. sleep: a 33.3% per-turn wake roll instead of PS's 1-3 turn counter.
8. rawst-berry: never cures move/ability burns ("burn" vs stored "Burned").
9. aspear-berry: never cures freeze ("freeze" vs stored "Frozen").
10. leechseed: missing (backlog).
11. partiallytrapped (bind/wrap/etc.): missing (backlog).
12. taunt: missing (backlog).

### Notable med
- adamant-orb / lustrous-orb: rule grouping gives every holder 1.2x on Dragon moves. soul-dew: Latios gets only the Psychic boost, Latias only the Dragon boost.
- thick-club: Alolan Marowak gets no boost (exact species match).
- Crit system: Scope Lens, Razor Claw, Lucky Punch, Stick and Lansat are inert, because the engine has no crit stages. Quick Claw and Custap are inert too: their actions are read by nothing.
- Starf always gives +2 Atk. Pinch berries (Figy etc.) don't confuse. Pecha doesn't cure bad poison. Status berries wait for the next turn start. Lum wipes every volatile.
- Focus Band is consumed when it activates. Metronome item is empty. Zoom Lens uses "slowest by raw stat" instead of "target already moved". Mental Herb cures confusion. Safety Goggles doesn't block sand. Klutz doesn't suppress items.
- Flame/Toxic Orb holders take status damage on the activation turn. The end-of-turn order is per-Pokémon, not PS's global residual order.
- The toxic counter isn't reset on switch-out. Sleep Talk/Snore can't be used while asleep. Freeze has no thaw on a Fire hit and no defrost-move thaw. Substitute is never bypassed (sound moves, Infiltrator).
- Spikes and Toxic Spikes have no layers, and Poison types don't absorb Toxic Spikes. Heavy-Duty Boots is missing. Strong Winds (Delta Stream) and Gravity have no entries. No freeze immunity in sun.
- Missing volatiles: encore (not in backlog), disable duration (not in backlog), torment, attract, curse, perishsong and yawn (backlog).

### Root-cause fixes that clear several findings at once
- Add `burn<->burned`, `freeze<->frozen`, poison -> also badly poisoned, `attract<->infatuated` and `disable<->disabled` to STATUS_ALIASES (ruleHelpers.ts:57-62). Fixes Rawst, Aspear, Pecha and part of Mental Herb.
- Add crit stages. Fixes 5 items and enables Focus Energy and high-crit moves.
- Add a duration field to field effects. Fixes weather, terrain, rooms, rocks, Light Clay and Terrain Extender.
- Add hazard layer counts. Fixes Spikes and Toxic Spikes.
