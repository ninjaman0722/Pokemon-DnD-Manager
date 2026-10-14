CHECKED: 176 entries, FINDINGS: 139

# PS parity audit — abilities m–z

Scope: `src/engine/data/abilities.ts` ids m–z (180 entries; 176 standard PS + 4 PS-nonstandard) vs PS `data/abilities.ts` (Gen 9). All findings by inspection.

Global note: an official ability's rules come only from `AbilityMechanics[ability_id]` (`rules/triggers.ts:6-11` getAbilityTriggers); engine properties such as `bypass_abilities`, `shed_skin_cure`, `multi_hit_parental_bond`, `type_changes_with_terrain` are read by `checkDynamicProperty` (`CombatantProperties.ts:569`) from those rules (or a custom ability). An entry whose only rule is `on_turn_start display_badge` therefore has NO battle effect unless engine code checks the ability id by name (only Libero/Protean do: `turn/TurnMoveExecutor.ts:195`). Confirmed by `__tests__/AbilitiesBacklog.test.ts:1612`, which has to inject a custom `bypass_abilities` trigger to make a `mold-breaker` mock bypass anything.

Global note 2 (move flags): official move data comes from PokeAPI (`utils/pokeApi.ts:70-90`, `flags: data.flags?.map(...) || []`), and PokeAPI move JSON has no `flags` field (checked: /api/v2/move/dark-pulse keys = accuracy, contest_*, damage_class, effect_*, generation, id, learned_by_pokemon, machines, meta, name, names, past_values, power, pp, priority, stat_changes, super_contest_effect, target, type). So `check_move_flag` (RuleEvaluator.ts:586-592 → ruleHelpers.ts:110 moveHasFlag) only works for flags listed in `data/moveGroups.json` (powder, sound, bullet, ball, heal, ...) and for "contact", which falls back to "any physical move". Flags pulse, slice, bite, punch, wind, recoil never match an official move; contact over-matches (Earthquake, Rock Slide, Bullet Seed count as contact). Affected abilities in this slice are flagged individually.
FIXED 87557c8: official moves carry PS flags and priority (src/engine/data/psMoves.json).


## Missing entries

None: every standard (non-CAP/LGPE/Custom/Future/Unobtainable, num>0) PS ability m–z has an id in our file (176/176). Our extras `mega-sol`, `piercing-drill`, `spicy-spray` are PS `isNonstandard: "Future"`; `mountaineer` is PS `isNonstandard: "CAP"` — out of scope, not audited further.

## Entries

### magic-bounce
- [missing-handler] [high] No effect: entry is only an `on_turn_start` badge; reflectable status moves (Stealth Rock, Toxic, Spore, Taunt...) are not bounced back.
  - ours: src/engine/data/abilities.ts:3849 — display_badge only; no engine code references magic-bounce.
  - PS: data/abilities.ts magicbounce.onTryHit / onAllyTryHitSide — "if (target === source || move.hasBounced || !move.flags['reflectable'] ...) return; ... this.actions.useMove(newMove, target, { target: source }); return null;"
  - fix: engine: on a reflectable move into a Magic Bounce holder (not semi-invulnerable, not already bounced, breakable by Mold Breaker), cancel it and re-run it from the holder at the user.
  - FIXED 19a608c (the PS reflectable flag was already in psMoves.json)

### magic-guard
- [missing-handler] [med] Engine-coded self-damage paths ignore Magic Guard: contact recoil (Rough Skin/Iron Barbs) and Mind Blown/Steel Beam recoil subtract HP directly. Rule-driven `deal_damage` (status, weather) is blocked correctly (RuleEvaluator.ts:810).
  - ours: src/engine/turn/TurnMoveExecutor.ts:846-852 (contact recoil), :303-305 (recoil_half_hp_move) — no `magic_guard` / on_damage_calculation check.
  - PS: data/abilities.ts magicguard.onDamage — "if (effect.effectType !== 'Move') { ... return false; }"
  - fix: route those two damage paths through the same indirect-damage helper (indirectDamageMultiplier / magic_guard check).
  - FIXED 8f06d96 (contact recoil and Mind Blown / Steel Beam self-damage)

### magician
- [missing-handler] [med] No effect: never steals the target's item after a damaging move.
  - ours: src/engine/data/abilities.ts:3892 — display_badge only.
  - PS: data/abilities.ts magician.onAfterMoveSecondarySelf — "if (... source.item || ... move.category === 'Status') return; ... const yourItem = pokemon.takeItem(source);"
  - fix: on_attack_hit (once per move, attacker has no item, not Status) take the first hit target's item (reuse pickpocket_steal logic with reversed roles).
  - FIXED e3c443d

### magma-armor
- no finding (an already-frozen holder is thawed at turn start by the immunity sweep, TurnResolver.ts:100-110; PS thaws immediately in onUpdate — timing only).

### magnet-pull
- [missing-handler] [med] No effect: adjacent Steel-type foes are not trapped.
  - ours: src/engine/data/abilities.ts:3931 — display_badge only.
  - PS: data/abilities.ts magnetpull.onFoeTrapPokemon — "if (pokemon.hasType('Steel') && pokemon.isAdjacent(this.effectState.target)) { pokemon.tryTrap(true); }"
  - fix: passive `trap_opponents` with a condition target type = Steel (doesCombatantTrapOpponents already passes the target into context).
  - FIXED 7f81140 (trap_opponents for Steel-type foes)

### marvel-scale
- no finding.

### mega-launcher
- [missing-handler] [high] Never triggers on official moves: the rule needs move flag "pulse", which official (PokeAPI) moves never carry and moveGroups.json has no "pulse" group (see Global note 2).
  - ours: src/engine/data/abilities.ts:3976 — check_move_flag pulse → multiply_damage 1.5.
  - PS: data/abilities.ts megalauncher.onBasePower — "if (move.flags['pulse']) { return this.chainModify(1.5);"
  - fix: add a "pulse" group to moveGroups.json from PS moves.ts flags (and likewise slicing, bite, punch, wind, recoil/crash, contact).
  - FIXED 87557c8 (test 342ac76)

### merciless
- [wrong-scope] [med] Only fires on regular poison; a badly poisoned (Toxic) target is not crit. `check_status` "Poisoned" matches 'poisoned'/'poison' only; badly poisoned is stored as 'badly poisoned' and has no alias.
  - ours: src/engine/data/abilities.ts:4022 (status_value "Poisoned"); src/engine/rules/ruleHelpers.ts:57-68 (STATUS_ALIASES has no badly-poisoned mapping).
  - PS: data/abilities.ts merciless.onModifyCritRatio — "if (target && ['psn', 'tox'].includes(target.status)) return 5;"
  - fix: add a second rule for "Badly Poisoned" (or make "Poisoned" match badly poisoned in statusMatches).
  - FIXED 54d4a0a

### mimicry
- [missing-handler] [med] No effect: the engine supports `type_changes_with_terrain` (turn/TurnShared.ts:499-514) but the official entry never provides it, so the type never changes with terrain.
  - ours: src/engine/data/abilities.ts:4050 — display_badge only.
  - PS: data/abilities.ts mimicry.onTerrainChange — "case 'electricterrain': types = ['Electric']; ... default: types = pokemon.baseSpecies.types;"
  - fix: data: passive `type_changes_with_terrain`; also check the engine re-evaluates on terrain set/end mid-battle, not only on entry (TurnShared.ts:499 is an entry check).
  - PARTLY 27d06ce: the type is set on entry; a terrain change mid-battle is not followed yet
  - FIXED 6cbfc81 (terrain changes followed after every action and the residuals)

### minds-eye
- [missing-handler] [med] No effect: no evasion-ignoring, no Normal/Fighting hits on Ghost, no accuracy-drop immunity.
  - ours: src/engine/data/abilities.ts:4067 — display_badge only.
  - PS: data/abilities.ts mindseye.onModifyMove / onTryBoost — "move.ignoreEvasion = true; ... move.ignoreImmunity['Fighting'] = true; move.ignoreImmunity['Normal'] = true;" / "if (boost.accuracy && boost.accuracy < 0) { delete boost.accuracy;"
  - fix: passive `bypass_type` (as Scrappy should), `ignore_stat_drops` accuracy, and an ignore-target-evasion property.
  - PARTLY 50177e7: evasion ignored and accuracy drops blocked
  - FIXED 35f0cf2 (Normal/Fighting hit Ghost types)

### minus
- [wrong-scope] [med] Always boosts BOTH Attack and Sp. Atk by 1.5×, with no ally check. PS boosts only Sp. Atk, and only while an ally has Plus or Minus (so never in singles).
  - ours: src/engine/data/abilities.ts:4084-4119 — two unconditional passive multiply_stat 1.5 (Attack, Sp. Atk).
  - PS: data/abilities.ts minus.onModifySpA — "for (const allyActive of pokemon.allies()) { if (allyActive.hasAbility(['minus', 'plus'])) { return this.chainModify(1.5);"
  - fix: delete the Attack rule; gate the Sp. Atk rule on an ally (not self) having Plus/Minus.
  - FIXED 9c0f89d (Sp. Atk only, gated on check_ability other_allies plus,minus)

### mirror-armor
- [missing-handler] [med] No effect: stat drops from foes are not reflected back to the source.
  - ours: src/engine/data/abilities.ts:4120 — display_badge only.
  - PS: data/abilities.ts mirrorarmor.onTryBoost — "if (boost[b]! < 0) { ... delete boost[b]; if (source.hp) { ... this.boost(negativeBoost, source, target, null, true);"
  - fix: engine: in stat-stage reduction (evaluateStatStageReduction), when the target has a reflect-drops property and source ≠ target, apply the drop to the source instead (skip stats already at -6).
  - FIXED 56d587e (Sticky Web's drop has no source here, so it is not bounced; PS bounces it to the foe's first active)

### misty-surge
- [extra-behaviour] [high] Re-sets Misty Terrain at every turn start while the holder is active, so the terrain never ends and any other terrain set by a foe is overwritten next turn. PS sets it once on entry. Same pattern on psychic-surge, sand-stream, snow-warning, primordial-sea, orichalcum-pulse (and a–l: drizzle, drought, electric-surge, grassy-surge, hadron-engine, delta-stream, desolate-land).
  - ours: src/engine/data/abilities.ts:4137 — on_enter_field AND on_turn_start set_terrain Misty; RuleEvaluator.ts:894-907 set_terrain just overwrites `field_effects.terrain` (no duration).
  - PS: data/abilities.ts mistysurge.onStart — "this.field.setTerrain('mistyterrain');" (onStart only; terrain lasts 5 turns, moves.ts mistyterrain.condition.duration: 5)
  - fix: delete the on_turn_start rule (terrain/weather duration is a separate field-data gap).
  - FIXED 0f7329d

### mold-breaker
- [missing-handler] [high] No effect: the official entry never provides `bypass_abilities`, so `doesAttackerBypassAbilities` (CombatantProperties.ts:1459-1461) is always false for Mold Breaker — Levitate, Sturdy, Multiscale, Water Absorb, Wonder Guard etc. all still apply. (Same for Teravolt/Turboblaze; see below.)
  - ours: src/engine/data/abilities.ts:4169 — display_badge only; __tests__/AbilitiesBacklog.test.ts:1612-1620 has to inject a custom bypass_abilities trigger.
  - PS: data/abilities.ts moldbreaker.onModifyMove — "move.ignoreAbility = true;"
  - fix: data: passive `bypass_abilities` on mold-breaker, teravolt, turboblaze.
  - FIXED 70ce3aa (bypass_abilities; only PS flags.breakable abilities are ignored, data/psAbilities.json)

### moody
- no finding (moody_trigger excludes acc/eva, +2/-1 on different stats, RuleEvaluator.ts:1165-1176). Minor: our choices don't drop stats already at +6 (raise) / -6 (lower) from the pick list as PS does ("if (pokemon.boosts[statPlus] < 6) stats.push"); a DM could pick a capped stat. Not counted.

### motor-drive
- [missing-handler] [med] Electric moves are nullified but the +1 Speed never happens: the boost is a `passive` modify_stat rule, and passive modify_stat is never executed (only event rules run `modify_stat`, RuleEvaluator.ts:857; absorption path TurnMoveExecutor.ts:610-632 only heals/sets a flag/logs "blocked"). Same bug in sap-sipper and storm-drain.
  - ours: src/engine/data/abilities.ts:4203-4245.
  - PS: data/abilities.ts motordrive.onTryHit — "if (target !== source && move.type === 'Electric') { if (!this.boost({ spe: 1 })) {"
  - fix: add an absorb effect "Boost stat" (stat/stages params) to absorb_damage and apply it at TurnMoveExecutor.ts:614-627.
  - FIXED 58d983d (absorb_damage boost_stat/boost_stages)

### moxie
- no finding.

### multiscale
- no finding (Mold Breaker interaction is covered under mold-breaker).

### multitype
- [missing-handler] [low] Lacks the protection flags: no `cannot_be_copied` / `unsuppressable`, so Trace/Role Play/Skill Swap/Gastro Acid/Neutralizing Gas can take or suppress it. The plate type change itself is item-side.
  - ours: src/engine/data/abilities.ts:4322 — display_badge only.
  - PS: data/abilities.ts multitype.flags — "flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },"
  - fix: add passive cannot_be_copied + unsuppressable (same for rks-system).
  - FIXED (Wave 7, git log "Form abilities can't be suppressed": passive unsuppressable + cannot_be_copied)

### mummy
- [missing-handler] [med] No effect: a contact attacker's ability is not replaced with Mummy.
  - ours: src/engine/data/abilities.ts:4339 — display_badge only.
  - PS: data/abilities.ts mummy.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target, !source.isAlly(target))) { source.setAbility('mummy', target);"
  - fix: on_attack_hit (owner Target, contact) action that sets the attacker's ability_id to mummy unless its ability is unsuppressable or already mummy.
  - FIXED 33e6b89

### mycelium-might
- [missing-handler] [low] No effect: status moves don't move last in their bracket and don't ignore the target's ability.
  - ours: src/engine/data/abilities.ts:4356 — display_badge only.
  - PS: data/abilities.ts myceliummight.onFractionalPriority / onModifyMove — "if (move.category === 'Status') { return -0.1; }" / "move.ignoreAbility = true;"
  - fix: passive moves_last + bypass_abilities, both conditioned on check_move_category Status.
  - PARTLY 17bd635: status moves go last in their bracket; ignoring the target's ability (move.ignoreAbility) is left
  - FIXED (Wave 7, git log "Mold Breaker gaps"): its status moves bypass abilities: a passive bypass_abilities gated on check_move_category, read with the move by the executor (move_ignores_abilities)

### natural-cure
- no finding.

### neuroforce
- no finding.

### neutralizing-gas
- no finding (Ability Shield exemption belongs to the items audit).

### no-guard
- no finding.

### normalize
- [missing-handler] [med] No effect: moves are not turned Normal-type and get no 1.2× boost.
  - ours: src/engine/data/abilities.ts:4466 — display_badge only (engine "normalize" hits are unrelated string helpers).
  - PS: data/abilities.ts normalize.onModifyType / onBasePower — "move.type = 'Normal'; move.typeChangerBoosted = this.effect;" / "if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);"
  - fix: data: convert_move_type needs an "any type → normal" form (current action only converts from one type) + the 1.2× rule; exclude Hidden Power/Judgment/Multi-Attack/Natural Gift/Revelation Dance/Struggle/Techno Blast/Terrain Pulse/Weather Ball.
  - FIXED c329a48

### oblivious
- no finding.

### opportunist
- [missing-handler] [med] No effect: foe stat boosts are not copied.
  - ours: src/engine/data/abilities.ts:4544 — display_badge only.
  - PS: data/abilities.ts opportunist.onFoeAfterBoost — "if (boost[i]! > 0) { boostPlus[i] = (boostPlus[i] || 0) + boost[i]!;" (applied onAnyAfterMove / onResidual)
  - fix: engine hook in stat-stage application: when a foe gains positive stages from anything but Opportunist/Mirror Herb, queue the same gains for the holder.
  - FIXED 56d587e (copies at once, not after the move as PS onAnyAfterMove; Mirror Herb item added too)

### orichalcum-pulse
- [missing-handler] [high] Sets sun but never boosts Attack: PS gives 5461/4096 (~1.33×) Attack in sun / harsh sun. Koraidon's main damage source is missing. (Hadron Engine, a–l slice, likely the same — check there.)
  - ours: src/engine/data/abilities.ts:4561-4592 — only set_weather rules.
  - PS: data/abilities.ts orichalcumpulse.onModifyAtk — "if (['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())) { return this.chainModify([5461, 4096]);"
  - fix: add passive multiply_stat Attack 1.3333 with check_weather Sun (counts_as covers Harsh Sunshine); must respect Utility Umbrella via effectiveWeather.
  - FIXED 651fb63
- [extra-behaviour] [high] on_turn_start re-sets Sunshine every turn (see misty-surge).
  - ours: src/engine/data/abilities.ts:4561 — on_turn_start set_weather Sunshine.
  - PS: data/abilities.ts orichalcumpulse.onStart — "if (this.field.setWeather('sunnyday')) {" (onStart only)
  - fix: delete the on_turn_start rule.
  - FIXED 0f7329d

### overcoat
- [missing-handler] [med] No effect: no sandstorm chip immunity and no powder-move immunity (Spore, Sleep Powder, Rage Powder...).
  - ours: src/engine/data/abilities.ts:4593 — display_badge only.
  - PS: data/abilities.ts overcoat.onImmunity / onTryHit — "if (type === 'sandstorm' || type === 'hail' || type === 'powder') return false;" / "if (move.flags['powder'] && target !== source && this.dex.getImmunity('powder', target)) {"
  - fix: passive immunity "Sandstorm Damage" + "Powder Moves".
  - FIXED 0a6f6b6

### overgrow
- [wrong-value] [low] Threshold is 33% of max HP; PS uses hp <= maxhp/3. A Pokémon between 33% and 33.33% (e.g. 100/300 HP) gets no boost. Same in torrent, swarm (and blaze, a–l).
  - ours: src/engine/data/abilities.ts:4610 — check_hp_percent ≤ 33.
  - PS: data/abilities.ts overgrow.onModifyAtk — "if (move.type === 'Grass' && attacker.hp <= attacker.maxhp / 3) {"
  - fix: threshold 33.334 (or a formula hp*3 <= maxhp).
  - FIXED 5eec6d6 (33.3334%)

- [wrong-scope] [high] No check_is_attacker: while the holder is at ≤ 1/3 HP, EVERY Grass move on the field gets 1.5× — including the foe's Grass attacks into the low-HP holder (getPassiveDamageMultiplier runs every active Pokémon's passive rules, CombatantProperties.ts:1009-1015; `target: self` on check_hp_percent only picks whose HP is read). Same in torrent and swarm.
  - ours: src/engine/data/abilities.ts:4610.
  - PS: data/abilities.ts overgrow.onModifyAtk — "onModifyAtk(atk, attacker, defender, move) { if (move.type === 'Grass' && attacker.hp <= attacker.maxhp / 3) {" (holder's own attack stat)
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, Attack step)

### own-tempo
- [missing-handler] [med] Lacks the Gen 8+ Intimidate block (Oblivious has it at :4483 as immunity "Ability Effects" Intimidate; Own Tempo doesn't).
  - ours: src/engine/data/abilities.ts:4643 — confusion immunity only.
  - PS: data/abilities.ts owntempo.onTryBoost — "if (effect.name === 'Intimidate' && boost.atk) { delete boost.atk;"
  - fix: add passive immunity {immunity_type: "Ability Effects", ability_name: "Intimidate"}.
  - FIXED 9e758e2

### parental-bond
- [missing-handler] [med] No effect: the executor reads `multi_hit_parental_bond` (turn/TurnMoveExecutor.ts:1062) but the official entry never provides it, so Mega Kangaskhan hits once.
  - ours: src/engine/data/abilities.ts:4665 — display_badge only.
  - PS: data/abilities.ts parentalbond.onPrepareHit — "move.multihit = 2; move.multihitType = 'parentalbond';" (second hit 0.25×, sim/battle-actions.ts modifyDamage)
  - fix: data: passive multi_hit_parental_bond; then verify the executor's second-hit multiplier is 0.25 and it skips status/multihit/charge/spread moves.
  - PARTLY 27d06ce: hits twice; the second hit is floor(first x 0.25), not its own damage calc / roll, and spread / noparentalbond moves are not excluded
  - FIXED 3b7e762 (the second hit is its own hit: crit / damage roll, modify(base, 0.25) after the spread step; spread / multihit / noparentalbond / charge / futuremove excluded)

### pastel-veil
- [missing-handler] [low] Only protects the holder; PS also blocks poison on allies and cures poisoned allies on entry (doubles only).
  - ours: src/engine/data/abilities.ts:4682 — self poison immunity.
  - PS: data/abilities.ts pastelveil.onAllySetStatus / onStart — "if (!['psn', 'tox'].includes(status.id)) return; ... return false;" / "for (const ally of pokemon.alliesAndSelf()) { if (['psn', 'tox'].includes(ally.status)) {"
  - fix: an ally-scoped immunity (as Flower Veil / Sweet Veil need).
  - FIXED 6f9f60d (protects_allies; ally poison cure runs at turn start, not the instant an ally switches in)

### perish-body
- [missing-handler] [med] No effect: the engine supports `perish_body_contact_trigger` but the official entry never provides it.
  - ours: src/engine/data/abilities.ts:4704 — display_badge only; CombatantProperties.ts:158 defines the property.
  - PS: data/abilities.ts perishbody.onDamagingHit — "if (!this.checkMoveMakesContact(move, source, target) || source.volatiles['perishsong']) return; ... source.addVolatile('perishsong'); target.addVolatile('perishsong');"
  - fix: data: passive perish_body_contact_trigger (consumer already exists at turn/TurnMoveExecutor.ts:787).
  - FIXED 27d06ce

### pickpocket
- [missing-handler] [med] No effect: the `pickpocket_steal` action exists (RuleEvaluator.ts:1077) but the official entry only shows a badge.
  - ours: src/engine/data/abilities.ts:4721 — display_badge only.
  - PS: data/abilities.ts pickpocket.onAfterMoveSecondary — "if (source && source !== target && move?.flags['contact']) { if (target.item || ...) return; const yourItem = source.takeItem(target);"
  - fix: on_attack_hit owner Target, check_move_flag contact, holder has no item → pickpocket_steal.
  - FIXED 27d06ce

### pickup
- [missing-handler] [low] No effect: doesn't recover an item another Pokémon consumed this turn.
  - ours: src/engine/data/abilities.ts:4738 — display_badge only.
  - PS: data/abilities.ts pickup.onResidual — "if (pokemon.item) return; const pickupTargets = this.getAllActive().filter(target => (target.lastItem && target.usedItemThisTurn && ..."
  - fix: on_turn_end action restoring a consumed item (needs lastItem/usedItemThisTurn tracking).
  - FIXED (Wave 7, git log "Pickup"): passive pickup_active, residual 28.2; used_item_this_turn set by consume_held_item / Mirror Herb; several sources = DM pick pickup_<id>

### pixilate
- [missing-handler] [high] Converts Normal moves to Fairy but has NO 1.2× boost (Aerilate at :19-58 has the extra multiply_damage 1.2 rule; Pixilate doesn't). Sylveon/Mega Gardevoir/Mega Altaria lose 20% damage. Check refrigerate too.
  - ours: src/engine/data/abilities.ts:4772-4789 — convert_move_type only.
  - PS: data/abilities.ts pixilate.onBasePower — "if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);"
  - fix: add the Aerilate-style rule: check_original_move_type normal → multiply_damage 1.2.
  - FIXED 5eec6d6 (onBasePower [4915, 4096] rule added)
- [wrong-scope] [low] No exclusion list: Weather Ball, Terrain Pulse, Judgment, Multi-Attack, Natural Gift, Revelation Dance, Techno Blast are converted too (getModifiedMoveType, CombatantProperties.ts:1698-1726, only checks the from-type). Applies to every -ate ability.
  - ours: src/engine/CombatantProperties.ts:1713-1720.
  - PS: data/abilities.ts pixilate.onModifyType — "const noModifyType = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball',];"
  - fix: a moveGroups.json `type_change_exempt` list checked in getModifiedMoveType.
  - FIXED (Wave 7, already: check_move_name Not Equal To the noModifyType list on both rules; test in git log "Re-checked: Toxic cap")

### plus
- [wrong-scope] [med] Same as minus: unconditional 1.5× Attack AND Sp. Atk; PS is Sp. Atk only and only with a Plus/Minus ally.
  - ours: src/engine/data/abilities.ts:4790-4825.
  - PS: data/abilities.ts plus.onModifySpA — "for (const allyActive of pokemon.allies()) { if (allyActive.hasAbility(['minus', 'plus'])) { return this.chainModify(1.5);"
  - fix: as minus.
  - FIXED 9c0f89d (as minus)

### poison-heal
- [wrong-value] [high] Poison still hurts and only regular poison heals. (1) Status damage is skipped only when the holder has the `poison_heal` property (data/statuses.ts:92-170, check_dynamic_property poison_heal), which the official entry never provides — so regular poison nets 0 instead of +1/8. (2) The heal rule matches status "Poison", which doesn't match "badly poisoned" (ruleHelpers.ts:57-68) — so a Toxic Orb Gliscor/Breloom takes full escalating toxic damage and never heals.
  - ours: src/engine/data/abilities.ts:4826-4859 — on_turn_end, check_status "Poison" → restore_hp 1/8.
  - PS: data/abilities.ts poisonheal.onDamage — "if (effect.id === 'psn' || effect.id === 'tox') { this.heal(target.baseMaxhp / 8); return false; }"
  - fix: replace with passive `poison_heal` + an on_turn_end heal that matches both poisoned and badly poisoned.
  - FIXED 54d4a0a (passive poison_heal stops the damage; the heal matches bad poison)

### poison-point
- no finding.

### poison-puppeteer
- [missing-handler] [low] No effect: poisoning a target with a move doesn't also confuse it (Pecharunt only).
  - ours: src/engine/data/abilities.ts:4890 — display_badge only.
  - PS: data/abilities.ts poisonpuppeteer.onAnyAfterSetStatus — "if (status.id === 'psn' || status.id === 'tox') { target.addVolatile('confusion'); }"
  - fix: hook after a holder's move applies poison/toxic → apply confusion.
  - FIXED (Wave 7, git log "Poison Puppeteer"): passive add_status_on_inflict (move-caused statuses only), gated on check_species pecharunt

### poison-touch
- no finding.

### power-construct
- [missing-handler] [low] Lacks the cantsuppress / no-copy flags (no `unsuppressable` / `cannot_be_copied`), so Gastro Acid, Neutralizing Gas, Skill Swap, Role Play and Trace work on it.
  - ours: src/engine/data/abilities.ts:4935 — single change_form rule.
  - PS: data/abilities.ts powerconstruct.flags — "flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },"
  - fix: add passive unsuppressable + cannot_be_copied.
  - FIXED (Wave 7, git log "Form abilities can't be suppressed": passive unsuppressable + cannot_be_copied)
- [unsure] [low] Timing/HP: we check at start and end of turn (on_form_shift) with `hp_change: 100`; PS only at end of turn (onResidual) and lets formeChange raise max HP keeping damage taken. Settle by reading formChange.ts hp_change semantics vs sim/pokemon.ts formeChange for Zygarde-Complete.
  - ours: src/engine/data/abilities.ts:4935-4971.
  - PS: data/abilities.ts powerconstruct.onResidual — "if (pokemon.species.id === 'zygardecomplete' || pokemon.hp > pokemon.maxhp / 2) return;"
  - fix: event on_turn_end equivalent only; confirm HP math.
  - FIXED (Wave 7, git log "Power Construct"): on_turn_end residual 29 only, Zygarde only; applyFormChange does PS updateMaxHp for any new base HP (Zygarde-Complete added to psPokedex forms), replacing the flat +100 (and Tera Shift's formula)

### power-of-alchemy
- [missing-handler] [low] No effect: doesn't copy a fainted ally's ability (doubles). The engine has `copy_ability_on_ally_faint` but the entry doesn't provide it.
  - ours: src/engine/data/abilities.ts:4972-5001 — cannot_be_copied + badge.
  - PS: data/abilities.ts powerofalchemy.onAllyFaint — "if (ability.flags['noreceiver'] || ability.id === 'noability') return; this.effectState.target.setAbility(ability, target);"
  - fix: add passive copy_ability_on_ally_faint.
  - FIXED (Wave 7, git log "Doubles ally abilities": new event on_ally_faint (move KO, residual faint) + set_ability from the fainted ally unless it is cannot_be_copied)

### power-spot
- [missing-handler] [low] No effect: allies' moves aren't boosted 1.3× (doubles).
  - ours: src/engine/data/abilities.ts:5002 — display_badge only.
  - PS: data/abilities.ts powerspot.onAllyBasePower — "if (attacker !== this.effectState.target) { return this.chainModify([5325, 4096]);"
  - fix: passive multiply_damage 1.3 with a condition "attacker is an ally of the holder, not the holder".
  - FIXED (Wave 7, git log "Doubles ally abilities": Battery's Attacker Side x5325/4096 without the Special check)

### prankster
- [missing-handler] [high] No Gen 7+ Dark-type immunity: Prankster-boosted status moves still hit Dark-type foes. Nothing in the engine checks it (only the +1 priority at CombatantProperties.ts:1166).
  - ours: src/engine/data/abilities.ts:5019 — passive prankster_active.
  - PS: sim/battle-actions.ts hitStepTryImmunity (L672) — "} else if (this.battle.gen >= 7 && move.pranksterBoosted && pokemon.hasAbility('prankster') && !targets[i].isAlly(pokemon) && !this.dex.getImmunity('prankster', target)) {"
  - fix: in the executor's per-target checks, fail a status move from a prankster_active user against a non-ally Dark-type target.
  - FIXED 87557c8

### pressure
- [missing-handler] [med] No effect: foes' moves targeting the holder use 1 PP, though PP is tracked (turn/TurnMoveExecutor.ts:176-180).
  - ours: src/engine/data/abilities.ts:5049 — display_badge only.
  - PS: data/abilities.ts pressure.onDeductPP — "if (target.isAlly(source)) return; return 1;"
  - fix: passive property read at the PP deduction: +1 PP per non-ally Pressure target.
  - FIXED f8bde70

### primordial-sea
- [missing-handler] [med] Weather is never protected or cleared: other weather can replace Heavy Rain (only restored next turn by the on_turn_start rule), and Heavy Rain is not cleared when the last Primordial Sea holder leaves. Same for desolate-land / delta-stream (a–l).
  - ours: src/engine/data/abilities.ts:5066-5097 — set_weather on enter + every turn start; no engine code for strong-weather locks (no grep hits).
  - PS: data/abilities.ts primordialsea.onAnySetWeather / onEnd — "if (this.field.getWeather().id === 'primordialsea' && !strongWeathers.includes(weather.id)) return false;" / "this.field.clearWeather();"
  - fix: weather-lock + clear-on-exit properties for the three strong weathers.
  - FIXED 0f7329d (strong weather)
- [extra-behaviour] [med] on_turn_start re-set (see misty-surge).
  - ours: src/engine/data/abilities.ts:5066.
  - PS: data/abilities.ts primordialsea.onStart — "this.field.setWeather('primordialsea');"
  - fix: delete the on_turn_start rule once the lock exists.
  - FIXED 0f7329d

### prism-armor
- [wrong-scope] [med] Rule has no check_is_target, and getPassiveDamageMultiplier (CombatantProperties.ts:1009-1015) runs every active Pokémon's passive multiply_damage — so Necrozma's OWN super-effective attacks are also cut to 0.75×. (Same data bug: solid-rock, thick-fat, wonder-guard, wind-rider, overgrow/torrent/swarm, rocky-payload, sharpness, steelworker, steely-spirit, transistor.)
  - ours: src/engine/data/abilities.ts:5098 — passive, IF check_type_effectiveness SE THEN multiply_damage 0.75.
  - PS: data/abilities.ts prismarmor.onSourceModifyDamage — "if (target.getMoveHitData(move).typeMod > 0) { return this.chainModify(0.75);" (holder as target only)
  - fix: add check_is_target.
  - FIXED 5eec6d6 (owner Target)

### propeller-tail
- [missing-handler] [low] No effect: ignores redirection (Follow Me, Storm Drain) in doubles.
  - ours: src/engine/data/abilities.ts:5122 — display_badge only.
  - PS: data/abilities.ts propellertail.onModifyMove — "move.tracksTarget = move.target !== 'scripted';"
  - fix: passive "ignore redirection" property read where redirection happens.
  - FIXED (Wave 7, already: track_target since Wave 6; test in git log "Doubles ally abilities")

### protean
- [wrong-scope] [low] The once-per-switch flag is set even when the type doesn't change (move type already equals the user's sole type), using up Protean; PS only sets it after a real change. Also the name fallback `['libero','protean'].includes(actor.ability_id)` ignores ability suppression (Gastro Acid / Neutralizing Gas).
  - ours: src/engine/turn/TurnMoveExecutor.ts:193-202; data src/engine/data/abilities.ts:5139 badge only.
  - PS: data/abilities.ts protean.onPrepareHit — "if (type && type !== '???' && source.getTypes().join() !== type) { if (!source.setType(type)) return; this.effectState.protean = true;"
  - fix: data: passive type_change_on_move_use (drop the name fallback); only set type_changed_this_switch when the types differ.
  - FIXED (Wave 7, git log "Protean / Libero"): passive type_change_on_move_use in the data (no name fallback, so suppression works); the flag is used only by a real change; Future Sight / Doom Desire skipped

### protosynthesis
- [missing-handler] [high] No effect: Paradox Pokémon get no 1.3× (Speed 1.5×) best-stat boost in sun or from Booster Energy.
  - ours: src/engine/data/abilities.ts:5156 — display_badge only.
  - PS: data/abilities.ts protosynthesis.onWeatherChange / condition.onModifyAtk..onModifySpe — "if (this.field.isWeather('sunnyday')) { pokemon.addVolatile('protosynthesis');" / "return this.chainModify([5325, 4096]);" (Spe: "return this.chainModify(1.5);")
  - fix: passive best-stat multiplier while weather is Sunshine (PS checks isWeather('sunnyday')) or a Booster Energy flag; not affected by Utility Umbrella. Same for quark-drive with Electric Terrain.
  - FIXED da78bf9 (best stat read live; see SHOWDOWN_REFERENCE known gaps)

### psychic-surge
- [extra-behaviour] [high] on_turn_start re-sets Psychic Terrain every turn (see misty-surge).
  - ours: src/engine/data/abilities.ts:5173.
  - PS: data/abilities.ts psychicsurge.onStart — "this.field.setTerrain('psychicterrain');"
  - fix: delete the on_turn_start rule.
  - FIXED 0f7329d

### punk-rock
- no finding.

### pure-power
- no finding.

### purifying-salt
- [wrong-scope] [high] Engine shares every ally's status immunities with the whole side: isImmuneToStatus checks each active ally's `status_immunity_all` / `status_immunity_X` and on_incoming_status block_status rules (CombatantProperties.ts:1518-1531 and 1541-1555). So a Purifying Salt (or Insomnia, Limber, Water Veil, Vital Spirit, Own Tempo...) ally makes its partner immune too. In PS only Sweet Veil, Pastel Veil, Flower Veil and Aroma Veil have ally handlers (onAllySetStatus / onAllyTryAddVolatile).
  - ours: src/engine/CombatantProperties.ts:1541-1555 ("Check active allies' status immunities"); data src/engine/data/abilities.ts:5280.
  - PS: data/abilities.ts purifyingsalt.onSetStatus — "onSetStatus(status, target, source, effect) { ... return false; }" (no onAllySetStatus; compare pastelveil.onAllySetStatus)
  - fix: drop the generic ally loops; give the veil abilities an explicit ally-scoped immunity.
  - FIXED 6f9f60d
- [extra-behaviour] [low] `status_immunity_all` also blocks volatile "statuses" routed through isImmuneToStatus (e.g. confusion); PS blocks only major statuses plus Yawn ("if (status.id === 'yawn')"). unsure whether confusion is routed through isImmuneToStatus for move secondaries; settle by tracing apply_status for confusion.
  - ours: src/engine/CombatantProperties.ts:1534.
  - PS: data/abilities.ts purifyingsalt.onTryAddVolatile — "if (status.id === 'yawn') { ... return null; }"
  - fix: limit status_immunity_all to major statuses + yawn.
  - FIXED (Wave 7, git log "Purifying Salt"): status_immunity_all covers the major statuses and Yawn only (confusion traced: apply_status -> isImmuneToStatus); Misty Terrain blocks confusion with its own block_status

### quark-drive
- [missing-handler] [high] No effect: no 1.3× / 1.5× best-stat boost in Electric Terrain or from Booster Energy (Iron Paradox Pokémon).
  - ours: src/engine/data/abilities.ts:5322 — display_badge only.
  - PS: data/abilities.ts quarkdrive.onTerrainChange / condition.onModifyAtk — "if (this.field.isTerrain('electricterrain')) { pokemon.addVolatile('quarkdrive');" / "return this.chainModify([5325, 4096]);"
  - fix: as protosynthesis, keyed on Electric Terrain.
  - FIXED da78bf9

### queenly-majesty
- no finding.

### quick-draw
- [missing-handler] [low] No effect: no 30% chance to move first in its bracket with a non-status move.
  - ours: src/engine/data/abilities.ts:5377 — display_badge only.
  - PS: data/abilities.ts quickdraw.onFractionalPriority — "if (move.category !== \"Status\" && this.randomChance(3, 10)) { ... return 0.1; }"
  - fix: turnOrder: 30% rollFor → act first within bracket (inverse of moves_last).
  - FIXED 17bd635

### quick-feet
- [missing-handler] [med] Paralysis still halves Speed for a Quick Feet holder: getEffectiveSpeed halves for any paralyzed combatant with no ability check, so a paralyzed holder ends at 0.75× instead of 1.5×.
  - ours: src/engine/turnOrder.ts:5-16 ("return isParalyzed(c) ? Math.floor(speed * 0.5) : speed;"); data src/engine/data/abilities.ts:5394.
  - PS: data/conditions.ts par.onModifySpe — "if (!pokemon.hasAbility('quickfeet')) { spe = Math.floor(spe * 50 / 100); }"
  - fix: a passive "ignore paralysis speed drop" property on quick-feet, checked in turnOrder.ts.
  - FIXED eb66d86

### rain-dish
- [missing-handler] [med] No effect: no 1/16 heal per turn in rain.
  - ours: src/engine/data/abilities.ts:5422 — display_badge only.
  - PS: data/abilities.ts raindish.onWeather — "if (effect.id === 'raindance' || effect.id === 'primordialsea') { this.heal(target.baseMaxhp / 16);"
  - fix: on_turn_end, check_weather Rain (counts_as covers Heavy Rain), heal_percent 6.25; skip under Utility Umbrella.
  - FIXED 0a6f6b6

### rattled
- [missing-handler] [med] Lacks the Gen 8+ Intimidate trigger (+1 Speed when Intimidated).
  - ours: src/engine/data/abilities.ts:5439 — on_attack_hit Bug/Ghost/Dark → +1 Spe only.
  - PS: data/abilities.ts rattled.onAfterBoost — "if (effect?.name === 'Intimidate' && boost.atk) { this.boost({ spe: 1 }); }"
  - fix: intimidate_boost Speed (the property Guard Dog/Competitive-style abilities use, CombatantProperties.ts intimidate_boost_X).
  - FIXED 9e758e2

### receiver
- [missing-handler] [low] No effect: doesn't take a fainted ally's ability (doubles); engine property copy_ability_on_ally_faint isn't provided.
  - ours: src/engine/data/abilities.ts:5467 — cannot_be_copied + badge.
  - PS: data/abilities.ts receiver.onAllyFaint — "this.effectState.target.setAbility(ability, target);"
  - fix: add passive copy_ability_on_ally_faint.
  - FIXED (Wave 7, git log "Doubles ally abilities": see power-of-alchemy)

### reckless
- [missing-handler] [high] Never triggers: needs move flag "recoil", which no official move has (Global note 2). PS keys on move.recoil / hasCrashDamage (Brave Bird, Double-Edge, Flare Blitz, Head Smash, Wood Hammer, Wild Charge, High Jump Kick, Jump Kick...).
  - ours: src/engine/data/abilities.ts:5497 — check_move_flag recoil → 1.2×.
  - PS: data/abilities.ts reckless.onBasePower — "if (move.recoil || move.hasCrashDamage) { return this.chainModify([4915, 4096]);"
  - fix: a moveGroups "recoil" list (recoil + crash moves from PS moves.ts) used by the condition.
  - FIXED 87557c8 (recoil derived from PS recoil / hasCrashDamage; test 342ac76)

### refrigerate
- [missing-handler] [med] Converts Normal → Ice but has no 1.2× boost (same bug as pixilate).
  - ours: src/engine/data/abilities.ts:5526-5543 — convert_move_type only.
  - PS: data/abilities.ts refrigerate.onBasePower — "if (move.typeChangerBoosted === this.effect) return this.chainModify([4915, 4096]);"
  - fix: add check_original_move_type normal → multiply_damage 1.2.
  - FIXED 5eec6d6 (onBasePower [4915, 4096] rule added)

### regenerator
- [wrong-value] [low] Heals floor(maxHP × 33.33%) instead of trunc(maxHP / 3): one HP short whenever maxHP is a multiple of 3 (e.g. 300 → 99 not 100).
  - ours: src/engine/data/abilities.ts:5544 — heal_percent 33.33; RuleEvaluator.ts:789-793 "Math.floor((t.max_hp * percent) / 100)".
  - PS: data/abilities.ts regenerator.onSwitchOut — "pokemon.heal(pokemon.baseMaxhp / 3);"
  - fix: restore_hp with amount "1/3" (Percent Max HP fraction) instead of 33.33%.
  - FIXED (Wave 7, git log "Heal rounding"): restore_hp floor([target.max_hp] / 3)

### ripen
- no finding for the doubled berry heal/boost (items.ts gates on ripen_active). Not verified: the halved resist-berry damage (PS "onSourceModifyDamage ... if (target.abilityState.berryWeaken) return this.chainModify(0.5);" → resist berries go to 0.25×) — check the resist-berry rules in items.ts for a ripen_active branch.

### rivalry
- [missing-handler] [low] No effect: no 1.25× vs same gender / 0.75× vs opposite gender.
  - ours: src/engine/data/abilities.ts:5593 — display_badge only.
  - PS: data/abilities.ts rivalry.onBasePower — "if (attacker.gender === defender.gender) { return this.chainModify(1.25); } else { return this.chainModify(0.75);"
  - fix: two passive multiply_damage rules with a gender comparison condition (needs a check_gender condition).
  - FIXED (Wave 7, git log "Badge-only abilities 2": new condition check_same_gender)

### rks-system
- [missing-handler] [low] Lacks cantsuppress / no-copy flags (see multitype).
  - ours: src/engine/data/abilities.ts:5610 — display_badge only.
  - PS: data/abilities.ts rkssystem.flags — "flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },"
  - fix: passive cannot_be_copied + unsuppressable.
  - FIXED (Wave 7, git log "Form abilities can't be suppressed": passive unsuppressable + cannot_be_copied)

### rock-head
- [missing-handler] [med] No effect: recoil damage is not prevented. (Recoil itself looks largely unimplemented for official moves — MoveMechanics.ts has `recoil_damage` on only two moves and no engine handler for that action id; that is a moves-audit issue.)
  - ours: src/engine/data/abilities.ts:5627 — display_badge only.
  - PS: data/abilities.ts rockhead.onDamage — "if (effect.id === 'recoil') { ... if (this.activeMove.id !== 'struggle') return null; }"
  - fix: passive "no recoil" property checked wherever recoil is applied.
  - FIXED 4ee3c6e

### rocky-payload
- [wrong-scope] [med] Unscoped passive multiply_damage (no check_is_attacker): while Bombirdier is active, EVERY Rock move on the field is 1.5×, including foes' Rock moves into Bombirdier (getPassiveDamageMultiplier runs each active Pokémon's passive rules, CombatantProperties.ts:1009-1015).
  - ours: src/engine/data/abilities.ts:5644.
  - PS: data/abilities.ts rockypayload.onModifyAtk — "onModifyAtk(atk, attacker, defender, move) { if (move.type === 'Rock') { ... return this.chainModify(1.5);" (holder's own attack stat)
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, Attack step)

### rough-skin
- [wrong-scope] [med] Fires on every physical hit instead of contact moves, doesn't fire when the hit KOs the holder, and is skipped when the attacker "bypasses abilities" (PS Rough Skin is not breakable).
  - ours: src/engine/turn/TurnMoveExecutor.ts:846-851 ("if (dmg > 0 && target.current_hp > 0 && !attackerBypasses) { const isPhysical = ..."); data src/engine/data/abilities.ts:5669 (contact_recoil 12.5).
  - PS: data/abilities.ts roughskin.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target, true)) { this.damage(source.baseMaxhp / 8, source, target);" (flags: {} — not breakable; onDamagingHit runs even if the target fainted)
  - fix: use the contact flag (after Global note 2 is fixed), drop the `target.current_hp > 0` and `!attackerBypasses` guards, respect Magic Guard / Long Reach / Protective Pads.
  - PARTLY 87557c8: contact flag, fires when the hit KOs the holder, not stopped by Mold Breaker; Magic Guard / Long Reach / Protective Pads still open
  - FIXED 8f06d96 (Magic Guard, Long Reach, Protective Pads via makesContact / blocksIndirectDamage)

### run-away
- no finding (PS has no battle handler).

### sand-force
- [missing-handler] [med] No effect: no 1.3× Rock/Ground/Steel boost in sand and no sandstorm chip immunity.
  - ours: src/engine/data/abilities.ts:5718 — display_badge only.
  - PS: data/abilities.ts sandforce.onBasePower / onImmunity — "if (move.type === 'Rock' || move.type === 'Ground' || move.type === 'Steel') { return this.chainModify([5325, 4096]);" / "if (type === 'sandstorm') return false;"
  - fix: passive multiply_damage 1.3 (check_is_attacker, check_weather Sandstorm, check_move_type Rock,Ground,Steel) + immunity "Sandstorm Damage".
  - FIXED 0a6f6b6

### sand-rush
- [missing-handler] [low] Lacks sandstorm chip immunity.
  - ours: src/engine/data/abilities.ts:5735 — Speed ×2 in sand only.
  - PS: data/abilities.ts sandrush.onImmunity — "if (type === 'sandstorm') return false;"
  - fix: add immunity "Sandstorm Damage".
  - FIXED (Wave 7, already: immunity Sandstorm Damage in the entry; test in git log "Color Change")

### sand-spit
- [missing-handler] [low] No effect: being hit doesn't start a sandstorm.
  - ours: src/engine/data/abilities.ts:5761 — display_badge only.
  - PS: data/abilities.ts sandspit.onDamagingHit — "this.field.setWeather('sandstorm');"
  - fix: on_attack_hit owner Target → set_weather Sandstorm.
  - FIXED (Wave 7, git log "Badge-only abilities"): on_damage_taken now carries the session, so a hit can change the weather / terrain

### sand-stream
- [extra-behaviour] [high] Re-sets Sandstorm at every turn start (see misty-surge): sand never ends and overrides the foe's weather each turn — Tyranitar/Hippowdon permanently win weather wars.
  - ours: src/engine/data/abilities.ts:5778 — on_enter_field + on_turn_start set_weather Sandstorm.
  - PS: data/abilities.ts sandstream.onStart — "this.field.setWeather('sandstorm');"
  - fix: delete the on_turn_start rule.
  - FIXED 0f7329d

### sand-veil
- [missing-handler] [med] Lacks sandstorm chip immunity (the evasion part matches: 1/1.25 = 3277/4096).
  - ours: src/engine/data/abilities.ts:5810 — evasion ×1.25 in sand only.
  - PS: data/abilities.ts sandveil.onImmunity — "if (type === 'sandstorm') return false;"
  - fix: add immunity "Sandstorm Damage".
  - FIXED 0a6f6b6

### sap-sipper
- [missing-handler] [med] Grass moves are nullified but the +1 Attack never happens (passive modify_stat is never executed; see motor-drive). Ally-targeted Grass moves (onAllyTryHitSide) also don't boost.
  - ours: src/engine/data/abilities.ts:5837-5879.
  - PS: data/abilities.ts sapsipper.onTryHit — "if (target !== source && move.type === 'Grass') { if (!this.boost({ atk: 1 })) {"
  - fix: as motor-drive.
  - PARTLY 58d983d: +1 Atk on absorb; the ally-side Grass move boost (onAllyTryHitSide) is still missing
  - FIXED 310fd5c (absorb_damage ally_side: an ally's Grass allySide / allyTeam move raises it too)

### schooling
- [missing-handler] [med] No effect: `schooling_active` has no consumer anywhere in the engine (grep), so Wishiwashi never enters School Form. Also lacks cantsuppress/no-copy flags.
  - ours: src/engine/data/abilities.ts:5880-5909 — badge + passive schooling_active.
  - PS: data/abilities.ts schooling.onStart / onResidual — "if (pokemon.hp > pokemon.maxhp / 4) { if (pokemon.species.id === 'wishiwashi') { pokemon.formeChange('Wishiwashi-School');"
  - fix: change_form rules on on_enter_field + on_form_shift (level ≥ 20, HP > 25% → School; ≤ 25% → Solo), plus unsuppressable/cannot_be_copied.
  - FIXED 0f04daf (change_form at 1/4 HP on entry and at the form check, level >= 20; unsuppressable + uncopyable)

### scrappy
- [missing-handler] [med] Normal/Fighting moves still can't hit Ghost types: no engine mechanism for ignoring type immunity exists (only TypeDictionary.ts immune_to).
  - ours: src/engine/data/abilities.ts:5910 — no bypass rule.
  - PS: data/abilities.ts scrappy.onModifyMove — "move.ignoreImmunity['Fighting'] = true; move.ignoreImmunity['Normal'] = true;"
  - fix: an "ignore Ghost immunity for Normal/Fighting" property read in the type-effectiveness calc (also needed by minds-eye).
  - FIXED 35f0cf2
- [extra-behaviour] [med] Gives flinch immunity, which PS Scrappy doesn't have (that's Inner Focus).
  - ours: src/engine/data/abilities.ts:5910-5925 — immunity status flinch.
  - PS: data/abilities.ts scrappy — only onModifyMove and onTryBoost ("if (effect.name === 'Intimidate' && boost.atk) { delete boost.atk;"); no flinch handler.
  - fix: delete the flinch immunity rule.
  - FIXED 35f0cf2

### screen-cleaner
- [missing-handler] [low] No effect: Reflect / Light Screen / Aurora Veil are not removed on entry.
  - ours: src/engine/data/abilities.ts:5951 — display_badge only.
  - PS: data/abilities.ts screencleaner.onStart — "for (const sideCondition of ['reflect', 'lightscreen', 'auroraveil']) { ... side.removeSideCondition(sideCondition);"
  - fix: on_enter_field action clearing those side conditions on both sides.
  - FIXED (Wave 7, git log "Badge-only abilities")

### seed-sower
- [missing-handler] [low] No effect: being hit doesn't set Grassy Terrain.
  - ours: src/engine/data/abilities.ts:5968 — display_badge only.
  - PS: data/abilities.ts seedsower.onDamagingHit — "this.field.setTerrain('grassyterrain');"
  - fix: on_attack_hit owner Target → set_terrain Grassy.
  - FIXED (Wave 7, git log "Badge-only abilities")

### serene-grace
- no finding.

### shadow-shield
- no finding.

### shadow-tag
- no finding.

### sharpness
- [missing-handler] [high] Never triggers on official moves: flag "slice" isn't on PokeAPI moves and moveGroups.json has no slice group (Global note 2). If flags are fixed, the rule is also unscoped (no check_is_attacker), so foes' slicing moves would get 1.5× while the holder is active.
  - ours: src/engine/data/abilities.ts:6046 — check_move_flag slice → multiply_damage 1.5.
  - PS: data/abilities.ts sharpness.onBasePower — "if (move.flags['slicing']) { return this.chainModify(1.5);"
  - fix: moveGroups "slicing" list from PS + add check_is_attacker.
  - FIXED 87557c8 ('slicing' + check_is_attacker; test 342ac76)

### shed-skin
- [missing-handler] [med] No effect: the engine defines `shed_skin_cure` but nothing consumes it and the entry doesn't provide it, so the 33% end-of-turn cure never happens.
  - ours: src/engine/data/abilities.ts:6071 — display_badge only; CombatantProperties.ts:209 (property definition only).
  - PS: data/abilities.ts shedskin.onResidual — "if (pokemon.hp && pokemon.status && this.randomChance(33, 100)) { ... pokemon.cureStatus();"
  - fix: on_turn_end rule: if any major status, 33% rollFor → cure_status all.
  - FIXED 27d06ce

### sheer-force
- [missing-handler] [high] The 1.3× boost never applies to official moves: the rule needs move flag "secondary", which no PokeAPI move has and moveGroups.json doesn't define (Global note 2; check_move_flag doesn't special-case "secondary" — RuleEvaluator.ts:586-592; a separate `check_move_secondary` condition exists at :599 but isn't used). Secondary suppression itself works (RuleEvaluator.ts:732).
  - ours: src/engine/data/abilities.ts:6088-6129 — passive check_move_flag secondary → multiply_damage 1.3.
  - PS: data/abilities.ts sheerforce.onBasePower — "if (move.hasSheerForce || move.hasSheerForceBoost) return this.chainModify([5325, 4096]);"
  - fix: switch the condition to check_move_secondary (then verify it detects PokeAPI meta ailment/stat_changes/flinch moves correctly, and excludes self-only effects as PS deletes move.self too).
  - FIXED 87557c8 (check_move_secondary on PS secondaries; test 342ac76)

### shell-armor
- no finding.

### shield-dust
- no finding (secondary blocking at RuleEvaluator.ts:733).

### shields-down
- [missing-handler] [med] No effect: `shields_down_active` has no consumer (grep), so Minior never switches Meteor/Core and Meteor form isn't status-immune. Also lacks cantsuppress/no-copy flags.
  - ours: src/engine/data/abilities.ts:6162-6191.
  - PS: data/abilities.ts shieldsdown.onResidual / onSetStatus — "if (pokemon.hp > pokemon.maxhp / 2) { if (pokemon.species.forme !== 'Meteor') { pokemon.formeChange('Minior-Meteor');" / "if (target.species.id !== 'miniormeteor' || target.transformed) return; ... return false;"
  - fix: change_form rules (enter + on_form_shift at the 50% line) + status_immunity_all gated on check_species minior-meteor + unsuppressable/cannot_be_copied.
  - FIXED 0f04daf (Meteor above 1/2 incl. status immunity; Core is always minior-red; Yawn not modelled)

### simple
- no finding.

### skill-link
- [missing-handler] [high] No effect: 2–5 hit moves still ask for a hit count (getMultiHitRange, battleSetup.ts:195-211, only reads move_override / multi_hit_min), and Triple Axel/Population Bomb keep per-hit accuracy. Cinccino/Cloyster lose most of their damage.
  - ours: src/engine/data/abilities.ts:6210 — display_badge only.
  - PS: data/abilities.ts skilllink.onModifyMove — "if (move.multihit && Array.isArray(move.multihit) && move.multihit.length) { move.multihit = move.multihit[1]; } if (move.multiaccuracy) { delete move.multiaccuracy; }"
  - fix: data: passive multi_hit_min with min_hits 5 would cover 2–5 hit moves via the existing Loaded Dice path; plus a no-multiaccuracy property.
  - FIXED f96fffd (per-hit accuracy for Triple Axel / Triple Kick is not modelled at all)

### slow-start
- [missing-handler] [med] No effect: Regigigas's Attack and Speed are never halved. TurnResolver.ts:277-325 only logs the end of a rule gated on check_turns_on_field, and the entry has no such rule.
  - ours: src/engine/data/abilities.ts:6227 — display_badge only.
  - PS: data/abilities.ts slowstart.onModifyAtk / onModifySpe / onStart — "this.effectState.counter = 5;" / "if (this.effectState.counter) { return this.chainModify(0.5);"
  - fix: passive multiply_stat Attack 0.5 and Speed 0.5 with check_turns_on_field < 5.
  - FIXED 0a6f6b6 (turns_on_field also counts the turn of a mid-turn switch-in; PS needs activeTurns)

### slush-rush
- no finding.

### sniper
- no finding.

### snow-cloak
- no finding.

### snow-warning
- [extra-behaviour] [high] Re-sets Snow at every turn start (see misty-surge).
  - ours: src/engine/data/abilities.ts:6323 — on_enter_field + on_turn_start set_weather Snow.
  - PS: data/abilities.ts snowwarning.onStart — "this.field.setWeather('snowscape');"
  - fix: delete the on_turn_start rule.
  - FIXED 0f7329d

### solar-power
- [missing-handler] [med] No 1/8 max-HP loss per turn in sun; only the Sp. Atk boost exists.
  - ours: src/engine/data/abilities.ts:6355 — passive Sp. Atk ×1.5 in Sunshine.
  - PS: data/abilities.ts solarpower.onWeather — "if (effect.id === 'sunnyday' || effect.id === 'desolateland') { this.damage(target.baseMaxhp / 8, target, target);"
  - fix: on_turn_end, check_weather Sunshine (counts_as covers Harsh Sunshine) → deal_damage 1/8 (Magic Guard-blockable); skip under Utility Umbrella.
  - FIXED 0a6f6b6

### solid-rock
- [wrong-scope] [med] No check_is_target: the holder's own super-effective attacks are also cut to 0.75× (and any SE hit on the field while it's active). See prism-armor.
  - ours: src/engine/data/abilities.ts:6382.
  - PS: data/abilities.ts solidrock.onSourceModifyDamage — "if (target.getMoveHitData(move).typeMod > 0) { return this.chainModify(0.75);"
  - fix: add check_is_target.
  - FIXED 5eec6d6 (owner Target)

### soul-heart
- no finding.

### soundproof
- no finding.

### speed-boost
- [extra-behaviour] [med] Boosts at the end of the turn the holder switched in (including after a mid-turn switch or a U-turn); PS requires pokemon.activeTurns > 0.
  - ours: src/engine/data/abilities.ts:6442 — on_turn_end +1 Spe, no condition (switch-in sets turns_on_field = 0, TurnShared.ts:467; TurnResolver.ts:275 increments it before the rule runs).
  - PS: data/abilities.ts speedboost.onResidual — "if (pokemon.activeTurns) { this.boost({ spe: 1 }); }"
  - fix: add a condition that the holder was already active at the start of this turn (e.g. check_turns_on_field > 1 given the pre-increment).
  - FIXED ebcd42e (turns_on_field = PS activeTurns at the residual; check_turns_on_field > 0)

### stakeout
- [missing-handler] [low] No effect: no 2× Attack/Sp. Atk against a target that switched in this turn.
  - ours: src/engine/data/abilities.ts:6484 — display_badge only.
  - PS: data/abilities.ts stakeout.onModifyAtk — "if (!defender.activeTurns) { return this.chainModify(2);"
  - fix: passive multiply_damage 2 with check_is_attacker + target turns_on_field = 0.
  - FIXED (Wave 7, git log "Badge-only abilities 2": passive Attack-step x2 with check_turns_on_field target 0)

### stall
- no finding.

### stalwart
- [missing-handler] [low] No effect: ignores redirection (doubles). See propeller-tail.
  - ours: src/engine/data/abilities.ts:6533 — display_badge only.
  - PS: data/abilities.ts stalwart.onModifyMove — "move.tracksTarget = move.target !== 'scripted';"
  - fix: as propeller-tail.
  - FIXED (Wave 7, already: track_target since Wave 6; test in git log "Doubles ally abilities")

### stamina
- no finding.

### stance-change
- [missing-handler] [low] Lacks cantsuppress / no-copy flags (no unsuppressable / cannot_be_copied). Form switching itself matches.
  - ours: src/engine/data/abilities.ts:6572-6635.
  - PS: data/abilities.ts stancechange.flags — "flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1 },"
  - fix: add passive unsuppressable + cannot_be_copied.
  - FIXED (Wave 7, git log "Form abilities can't be suppressed": passive unsuppressable + cannot_be_copied)

### static
- [extra-behaviour] [med] "contact" falls back to "any physical move" for official moves (RuleEvaluator.ts:590, Global note 2), so Static (and Poison Point, Flame Body, Effect Spore, Cute Charm, Poison Touch, Pickpocket...) triggers on Earthquake, Rock Slide, Bullet Seed etc.
  - ours: src/engine/data/abilities.ts:6636; src/engine/rules/RuleEvaluator.ts:590 ("if (expected === 'contact' && !(move.flags || []).length && norm(move.category || move.damage_class) === 'physical') has = true;").
  - PS: data/abilities.ts static.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target)) { if (this.randomChance(3, 10)) {"
  - fix: a moveGroups "contact" list from PS move flags.
  - FIXED 87557c8 (test 342ac76)

### steadfast
- [missing-handler] [low] No effect: no +1 Speed when flinched.
  - ours: src/engine/data/abilities.ts:6666 — display_badge only.
  - PS: data/abilities.ts steadfast.onFlinch — "this.boost({ spe: 1 });"
  - fix: rule on the flinch path (on_before_move_execution when flinched) → modify_stat Speed +1.
  - FIXED 7daed81 (on_flinch -> +1 Spe)

### steam-engine
- [missing-handler] [low] No effect: no +6 Speed when hit by Water/Fire moves.
  - ours: src/engine/data/abilities.ts:6683 — display_badge only.
  - PS: data/abilities.ts steamengine.onDamagingHit — "if (['Water', 'Fire'].includes(move.type)) { this.boost({ spe: 6 }); }"
  - fix: on_attack_hit owner Target, check_move_type Water,Fire → modify_stat Speed +6.
  - FIXED (already: on_attack_hit owner Target, Water / Fire -> +6 Speed; re-checked in Wave 7)

### steelworker
- [wrong-scope] [med] Unscoped passive: every Steel move on the field is 1.5× while the holder is active (foes' too). See rocky-payload.
  - ours: src/engine/data/abilities.ts:6700.
  - PS: data/abilities.ts steelworker.onModifyAtk — "onModifyAtk(atk, attacker, defender, move) { if (move.type === 'Steel') { return this.chainModify(1.5);"
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, Attack step)

### steely-spirit
- [wrong-scope] [med] Unscoped: boosts foes' Steel moves too. PS boosts the holder and its allies only (onAllyBasePower).
  - ours: src/engine/data/abilities.ts:6725.
  - PS: data/abilities.ts steelyspirit.onAllyBasePower — "if (move.type === 'Steel') { return this.chainModify(1.5);"
  - fix: condition "attacker is holder or holder's ally".
  - FIXED 5eec6d6 (owner Attacker Side, onAllyBasePower)

### stench
- [missing-handler] [low] No effect: damaging moves get no 10% flinch.
  - ours: src/engine/data/abilities.ts:6750 — display_badge only.
  - PS: data/abilities.ts stench.onModifyMove — "move.secondaries.push({ chance: 10, volatileStatus: 'flinch', });" (skipped if the move already flinches)
  - fix: on_attack_hit (attacker, non-status) apply_status flinch 10% is_secondary true, skipped for moves that already flinch.
  - FIXED (Wave 7, git log "Badge-only abilities 2": on_attack_hit 10% Flinched secondary unless the move has the derived PS flag `flinch`)

### sticky-hold
- [missing-handler] [med] No effect: Knock Off, Trick, Switcheroo, Thief, Covet, Magician, Pickpocket can take the holder's item.
  - ours: src/engine/data/abilities.ts:6767 — display_badge only.
  - PS: data/abilities.ts stickyhold.onTakeItem — "if ((source && source !== pokemon) || this.activeMove.id === 'knockoff') { ... return false; }"
  - fix: passive "item can't be removed" property checked by item-removal effects.
  - PARTLY e3c443d: Magician and Pickpocket blocked; Knock Off, Trick, Switcheroo, Thief and Covet don't take items yet (no engine support)
  - FIXED 8aa5b40 (Thief / Covet / Knock Off / Trick / Switcheroo now move items via pickpocket_steal, and Sticky Hold blocks them)

### storm-drain
- [missing-handler] [med] Water moves are nullified but no +1 Sp. Atk (passive modify_stat is never run; see motor-drive), and no Water-move redirection in doubles.
  - ours: src/engine/data/abilities.ts:6784-6826.
  - PS: data/abilities.ts stormdrain.onTryHit / onAnyRedirectTarget — "if (target !== source && move.type === 'Water') { if (!this.boost({ spa: 1 })) {" / "return this.effectState.target;"
  - fix: as motor-drive, plus a redirection property.
  - FIXED 58d983d (boost + redirect)

### strong-jaw
- [missing-handler] [high] Never triggers on official moves: flag "bite" isn't on PokeAPI moves and moveGroups.json has no bite group (Global note 2).
  - ours: src/engine/data/abilities.ts:6827 — check_move_flag bite → 1.5×.
  - PS: data/abilities.ts strongjaw.onBasePower — "if (move.flags['bite']) { return this.chainModify(1.5);"
  - fix: moveGroups "bite" list from PS.
  - FIXED 87557c8 (test 342ac76)

### sturdy
- [wrong-scope] [high] Survives ANY lethal hit at any HP, every time: the engine checks only `survive_fatal_hit && dmg >= current_hp` (no full-HP check), and the official entry has no check_hp_percent = 100 condition.
  - ours: src/engine/data/abilities.ts:6856-6872 (unconditional passive survive_fatal_hit); src/engine/turn/TurnMoveExecutor.ts:659, 688-691.
  - PS: data/abilities.ts sturdy.onDamage — "if (target.hp === target.maxhp && damage >= target.hp && effect && effect.effectType === 'Move') { ... return target.hp - 1;"
  - fix: add condition check_hp_percent (self) = 100 to the rule.
  - FIXED cd822ca
- [wrong-value] [med] OHKO moves aren't blocked: they deal current_hp−1 (DamageCalculator.ts:86-88 returns current_hp, Sturdy then trims to 1 HP) instead of failing.
  - ours: src/engine/DamageCalculator.ts:86-88; TurnMoveExecutor.ts:688-691.
  - PS: data/abilities.ts sturdy.onTryHit — "if (move.ohko) { this.add('-immune', pokemon, '[from] ability: Sturdy'); return null; }"
  - fix: an OHKO immunity property on sturdy checked before damage.
  - FIXED cd822ca

### suction-cups
- no finding.

### super-luck
- [missing-handler] [med] No effect: crit stage +1 never applied (no crit-stage system found by grep; crit chance is a fixed BASE_CRIT_CHANCE prompt).
  - ours: src/engine/data/abilities.ts:6903 — display_badge only.
  - PS: data/abilities.ts superluck.onModifyCritRatio — "return critRatio + 1;"
  - fix: a crit-stage property that changes the crit roll chance (1/24 → 1/8 → 1/2 → 100%); also needed for high-crit moves / Scope Lens.
  - FIXED 87557c8 (passive boost_critical_stage; test in ShowdownMoveData.test.ts)

### supersweet-syrup
- [missing-handler] [low] No effect: no −1 evasion to adjacent foes on first entry.
  - ours: src/engine/data/abilities.ts:6920 — display_badge only.
  - PS: data/abilities.ts supersweetsyrup.onStart — "if (pokemon.syrupTriggered) return; pokemon.syrupTriggered = true; ... this.boost({ evasion: -1 }, target, pokemon, null, true);"
  - fix: on_enter_field once-per-battle modify_stat evasion −1 on all_enemies.
  - FIXED (Wave 7, git log "Badge-only abilities") (once per battle; no Substitute check)

### supreme-overlord
- [missing-handler] [high] No effect: Kingambit gets no +10% power per fainted ally (max 5).
  - ours: src/engine/data/abilities.ts:6937 — display_badge only.
  - PS: data/abilities.ts supremeoverlord.onBasePower / onStart — "const fallen = Math.min(pokemon.side.totalFainted, 5);" / "const powMod = [4096, 4506, 4915, 5325, 5734, 6144]; return this.chainModify([powMod[this.effectState.fallen], 4096]);"
  - fix: passive multiply_damage with check_is_attacker and a formula on fainted allies counted at entry (needs a side fainted counter).
  - FIXED 80a6d60 (counts fainted roster Pokémon on its side; PS totalFainted also counts revived ones)

### surge-surfer
- no finding.

### swarm
- [wrong-scope] [high] No check_is_attacker (see overgrow): foes' Bug moves get 1.5× into a low-HP Swarm holder.
  - ours: src/engine/data/abilities.ts:6980.
  - PS: data/abilities.ts swarm.onModifyAtk — "if (move.type === 'Bug' && attacker.hp <= attacker.maxhp / 3) {"
  - fix: add check_is_attacker.
  - FIXED 5eec6d6
- [wrong-value] [low] 33% vs 1/3 threshold (see overgrow).
  - ours: src/engine/data/abilities.ts:6980 — check_hp_percent ≤ 33.
  - PS: data/abilities.ts swarm.onModifyAtk — "attacker.hp <= attacker.maxhp / 3"
  - fix: as overgrow.
  - FIXED 5eec6d6

### sweet-veil
- no finding (ally coverage comes from the generic ally-immunity loop noted under purifying-salt, which happens to be right for Sweet Veil).

### swift-swim
- no finding.

### sword-of-ruin
- no finding.

### symbiosis
- [missing-handler] [low] No effect: doesn't pass its item to an ally that used up its own (doubles).
  - ours: src/engine/data/abilities.ts:7082 — display_badge only.
  - PS: data/abilities.ts symbiosis.onAllyAfterUseItem — "const myItem = source.takeItem(); ... !pokemon.setItem(myItem)"
  - fix: hook on ally item consumption → move holder's item to ally.
  - FIXED (Wave 7, git log "Doubles ally abilities": passive give_item_to_ally, read when consume_held_item uses up an ally's item)

### synchronize
- [missing-handler] [med] No effect: burn/paralysis/poison inflicted by a foe is not passed back.
  - ours: src/engine/data/abilities.ts:7099 — display_badge only.
  - PS: data/abilities.ts synchronize.onAfterSetStatus — "if (status.id === 'slp' || status.id === 'frz') return; ... source.trySetStatus(status, target, ...);" (not from Toxic Spikes, not self-inflicted)
  - fix: an after-status-applied event (on_status_received) with action apply the same status to the source.
  - FIXED 266020a (passive `synchronize`, in applyRuleResult)

### tablets-of-ruin
- no finding.

### tangled-feet
- [missing-handler] [low] No effect: no halved accuracy against the holder while confused.
  - ours: src/engine/data/abilities.ts:7137 — display_badge only.
  - PS: data/abilities.ts tangledfeet.onModifyAccuracy — "if (target?.volatiles['confusion']) { return this.chainModify(0.5);"
  - fix: passive evasion ×2 (multiply_stat evasion) conditioned on self confused.
  - FIXED 50177e7

### tangling-hair
- no separate finding (contact over-match, see static).

### technician
- [wrong-scope] [med] Variable-power moves count as ≤60 BP: PokeAPI gives them `power: null` (checked: /api/v2/move/low-kick → power None), the executor stores `power: moveData.power || moveData.base_power || 0` (TurnMoveExecutor.ts:635), and check_move_bp compares that 0 (RuleEvaluator.ts:594-596). So Low Kick, Grass Knot, Heavy Slam, Gyro Ball, Electro Ball, Flail etc. always get 1.5×. Also checks the listed BP, not the BP after Acrobatics/Hex-style doubling.
  - ours: src/engine/data/abilities.ts:7183 — check_move_bp ≤ 60 → multiply_damage 1.5.
  - PS: data/abilities.ts technician.onBasePower — "const basePowerAfterMultiplier = this.modify(basePower, this.event.modifier); ... if (basePowerAfterMultiplier <= 60) {"
  - fix: check_move_bp should read the computed base power used by the damage calc (after basePowerCallback / move_override), and treat null as "variable", not 0.
  - FIXED 1a29cd5 (check_move_bp: null/0 never passes; move_override power is compared. Hex-style doubling done as a Base Power modifier still compares the listed power: PS chains earlier onBasePower modifiers first)

### telepathy
- [missing-handler] [low] No effect: doesn't avoid allies' damaging moves (doubles).
  - ours: src/engine/data/abilities.ts:7212 — display_badge only.
  - PS: data/abilities.ts telepathy.onTryHit — "if (target !== source && target.isAlly(source) && move.category !== 'Status') { ... return null;"
  - fix: on_before_move_execution block_move for ally-sourced damaging moves.
  - FIXED (Wave 7, git log "Doubles ally abilities": on_before_move_execution block_move for an ally's damaging move)

### tera-shell
- [missing-handler] [low] No effect: at full HP, hits are not made "not very effective" (Terapagos).
  - ours: src/engine/data/abilities.ts:7229 — display_badge only.
  - PS: data/abilities.ts terashell — "// effectiveness implemented in sim/pokemon.ts:Pokemon#runEffectiveness" (flags breakable)
  - fix: type-effectiveness hook: holder at full HP → every damaging hit 0.5× effectiveness.
  - FIXED 75353e4

### tera-shift
- [missing-handler] [low] No effect: Terapagos doesn't change to Terastal Form on entry; lacks cantsuppress flags.
  - ours: src/engine/data/abilities.ts:7246 — display_badge only.
  - PS: data/abilities.ts terashift.onSwitchIn — "if (pokemon.species.forme !== 'Terastal') { ... pokemon.formeChange('Terapagos-Terastal', this.effect, true);"
  - fix: on_enter_field change_form terapagos-terastal + unsuppressable/cannot_be_copied.
  - FIXED 75353e4

### teraform-zero
- [missing-handler] [low] No effect: doesn't clear weather/terrain on Terastallization.
  - ours: src/engine/data/abilities.ts:7263 — display_badge only.
  - PS: data/abilities.ts teraformzero.onAfterTerastallization — "this.field.clearWeather(); this.field.clearTerrain();"
  - fix: only if the engine models Terastallization; else document as a deliberate gap.
  - FIXED 75353e4

### teravolt
- [missing-handler] [med] No effect: same as mold-breaker (no bypass_abilities).
  - ours: src/engine/data/abilities.ts:7280 — display_badge only.
  - PS: data/abilities.ts teravolt.onModifyMove — "move.ignoreAbility = true;"
  - fix: passive bypass_abilities.
  - FIXED 70ce3aa

### thermal-exchange
- [missing-handler] [med] No +1 Attack when hit by a Fire move (burn immunity is present).
  - ours: src/engine/data/abilities.ts:7297 — burn immunity only.
  - PS: data/abilities.ts thermalexchange.onDamagingHit — "if (move.type === 'Fire') { this.boost({ atk: 1 }); }"
  - fix: on_attack_hit owner Target, check_move_type Fire → modify_stat Attack +1.
  - FIXED 0a6f6b6

### thick-fat
- [wrong-scope] [high] No check_is_target: the holder's OWN Fire and Ice attacks are halved (Snorlax's Fire Punch/Ice Punch/Ice Beam, Mamoswine's Icicle Crash), and every Fire/Ice attack on the field is halved while it's active. getPassiveDamageMultiplier runs each active Pokémon's passive multiply_damage (CombatantProperties.ts:1009-1015).
  - ours: src/engine/data/abilities.ts:7319-7368.
  - PS: data/abilities.ts thickfat.onSourceModifyAtk — "onSourceModifyAtk(atk, attacker, defender, move) { if (move.type === 'Ice' || move.type === 'Fire') { return this.chainModify(0.5);" (holder as defender only)
  - fix: add check_is_target to both rules.
  - FIXED 5eec6d6 (owner Target, onSourceModifyAtk step)

### tinted-lens
- no finding.

### torrent
- [wrong-scope] [high] No check_is_attacker (see overgrow): foes' Water moves get 1.5× into a low-HP Torrent holder.
  - ours: src/engine/data/abilities.ts:7398.
  - PS: data/abilities.ts torrent.onModifyAtk — "if (move.type === 'Water' && attacker.hp <= attacker.maxhp / 3) {"
  - fix: add check_is_attacker.
  - FIXED 5eec6d6
- [wrong-value] [low] 33% vs 1/3 threshold (see overgrow).
  - ours: src/engine/data/abilities.ts:7398.
  - PS: data/abilities.ts torrent.onModifyAtk — "attacker.hp <= attacker.maxhp / 3"
  - fix: as overgrow.
  - FIXED 5eec6d6

### tough-claws
- [extra-behaviour] [med] Boosts every physical move, not just contact moves (contact fallback, Global note 2): Earthquake, Rock Slide, Stone Edge get 1.3×.
  - ours: src/engine/data/abilities.ts:7431; RuleEvaluator.ts:590.
  - PS: data/abilities.ts toughclaws.onBasePower — "if (move.flags['contact']) { return this.chainModify([5325, 4096]);"
  - fix: moveGroups "contact" list.
  - FIXED 87557c8 (test 342ac76)

### toxic-boost
- [wrong-scope] [med] Doesn't trigger when badly poisoned (status_value "Poison" doesn't match "badly poisoned", ruleHelpers.ts:57-68) — the usual Toxic Orb setup.
  - ours: src/engine/data/abilities.ts:7460.
  - PS: data/abilities.ts toxicboost.onBasePower — "if ((attacker.status === 'psn' || attacker.status === 'tox') && move.category === 'Physical') {"
  - fix: match both poison statuses (as merciless).
  - FIXED 54d4a0a

### toxic-chain
- [missing-handler] [med] No effect: damaging moves don't get the 30% bad-poison chance (Okidogi, Munkidori, Fezandipiti).
  - ours: src/engine/data/abilities.ts:7488 — display_badge only.
  - PS: data/abilities.ts toxicchain.onSourceDamagingHit — "if (target.hasAbility('shielddust') || target.hasItem('covertcloak')) return; if (this.randomChance(3, 10)) { target.trySetStatus('tox', source);"
  - fix: on_attack_hit (attacker) apply_status "badly poisoned" 30% is_secondary true.
  - FIXED 050fb71

### toxic-debris
- [missing-handler] [low] No effect: physical hits don't lay Toxic Spikes on the attacker's side.
  - ours: src/engine/data/abilities.ts:7505 — display_badge only.
  - PS: data/abilities.ts toxicdebris.onDamagingHit — "if (move.category === 'Physical' && (!toxicSpikes || toxicSpikes.layers < 2)) { ... side.addSideCondition('toxicspikes', target);"
  - fix: on_attack_hit owner Target, physical → add a Toxic Spikes layer on the foe side (max 2).
  - FIXED (Wave 7, git log "Badge-only abilities 2": new action add_hazard, shared addHazardLayer with the hazard moves)

### trace
- no finding.

### transistor
- [wrong-scope] [med] Unscoped passive: every Electric move on the field gets 1.3× while Regieleki is active (foes' too). See rocky-payload.
  - ours: src/engine/data/abilities.ts:7552.
  - PS: data/abilities.ts transistor.onModifyAtk — "onModifyAtk(atk, attacker, defender, move) { if (move.type === 'Electric') { return this.chainModify([5325, 4096]);"
  - fix: add check_is_attacker.
  - FIXED 5eec6d6 (owner Attacker, Attack step [5325, 4096])

### triage
- no finding.

### truant
- no finding (by inspection the alternation matches for a Pokémon that acts every turn; the PS "didn't move the turn it switched in" case was not traced).

### turboblaze
- [missing-handler] [med] No effect: same as mold-breaker (no bypass_abilities).
  - ours: src/engine/data/abilities.ts:7666 — display_badge only.
  - PS: data/abilities.ts turboblaze.onModifyMove — "move.ignoreAbility = true;"
  - fix: passive bypass_abilities.
  - FIXED 70ce3aa

### unaware
- [missing-handler] [med] Only Atk/Def/SpA/SpD stages are ignored (DamageCalculator.ts:139-143). Accuracy and evasion stages are not: the hit chance always uses the attacker's accuracy stage (CombatantProperties.ts:1085) and the target's evasion, so an Unaware Clefable/Dondozo still suffers from Double Team / Minimize boosts.
  - ours: src/engine/data/abilities.ts:7683 — passive ignore_stat_stages; TurnMoveExecutor.ts:499-501 accuracy calc has no Unaware check.
  - PS: data/abilities.ts unaware.onAnyModifyBoost — "boosts['def'] = 0; boosts['spd'] = 0; boosts['evasion'] = 0;" / "boosts['atk'] = 0; boosts['def'] = 0; boosts['spa'] = 0; boosts['accuracy'] = 0;"
  - fix: zero the target's evasion stage when the attacker has Unaware, and the attacker's accuracy stage when the target has it.
  - FIXED 50177e7

### unburden
- [missing-handler] [med] No effect: Speed isn't doubled after the holder's item is used or removed.
  - ours: src/engine/data/abilities.ts:7700 — display_badge only.
  - PS: data/abilities.ts unburden.onAfterUseItem / onTakeItem / condition.onModifySpe — "pokemon.addVolatile('unburden');" / "if (!pokemon.item && !pokemon.ignoringAbility()) { return this.chainModify(2);"
  - fix: passive multiply_stat Speed 2 conditioned on "held item was lost this switch-in" (held_item_consumed or removed flag; not if it entered without an item).
  - FIXED a3251a9 (Skill Swapping Unburden onto an already itemless Pokémon would wrongly boost it; PS adds the volatile only while it has the ability)

### unnerve
- [missing-handler] [med] Doesn't stop foes eating berries in the real turn: the resolver checks `block_berry_consumption` (turn/TurnShared.ts:215-218), but the entry provides `block_item_effect` {item_tag: berry}, which only the preview reads (TurnPreviewCalculator.ts:157).
  - ours: src/engine/data/abilities.ts:7717.
  - PS: data/abilities.ts unnerve.onFoeTryEatItem — "return !this.effectState.unnerved;"
  - fix: change the action to block_berry_consumption (and check every berry-eating path uses it).
  - PARTLY 38c7c1b: HP berries are blocked in the real turn; status-cure berries still are not
  - FIXED 1a199cf (status-cure berries too)

### unseen-fist
- [missing-handler] [med] No effect: Urshifu's contact moves don't go through Protect.
  - ours: src/engine/data/abilities.ts:7734 — display_badge only.
  - PS: data/abilities.ts unseenfist.onModifyMove — "if (move.flags['contact']) delete move.flags['protect'];"
  - fix: passive bypass_protection gated on contact (bypass_protection exists as a move action, RuleDictionary).
  - FIXED 3233c7e

### vessel-of-ruin
- no finding.

### victory-star
- [missing-handler] [low] No effect: no 1.1× accuracy for the holder and allies.
  - ours: src/engine/data/abilities.ts:7772 — display_badge only.
  - PS: data/abilities.ts victorystar.onAnyModifyAccuracy — "if (source.isAlly(this.effectState.target) && typeof accuracy === 'number') { return this.chainModify([4506, 4096]);"
  - fix: passive multiply_stat accuracy 1.1 (self) plus an ally variant.
  - FIXED 50177e7

### vital-spirit
- no finding.

### volt-absorb
- no finding.

### wandering-spirit
- [missing-handler] [low] No effect: contact doesn't swap abilities with the attacker.
  - ours: src/engine/data/abilities.ts:7829 — display_badge only.
  - PS: data/abilities.ts wanderingspirit.onDamagingHit — "if (this.checkMoveMakesContact(move, source, target)) this.skillSwap(source, target);"
  - fix: on_attack_hit owner Target, contact → swap ability_ids (respect cannot_be_copied).
  - FIXED 33e6b89

### water-absorb
- no finding.

### water-bubble
- [missing-handler] [high] Only the burn immunity exists: no 2× Water attack and no halved Fire damage taken — Araquanid's defining effects.
  - ours: src/engine/data/abilities.ts:7864 — burn immunity only.
  - PS: data/abilities.ts waterbubble.onModifyAtk / onSourceModifyAtk — "if (move.type === 'Water') { return this.chainModify(2);" / "if (move.type === 'Fire') { return this.chainModify(0.5);"
  - fix: passive multiply_damage 2 (check_is_attacker, Water) and 0.5 (check_is_target, Fire).
  - FIXED 5eec6d6 (Water x2 (onModifyAtk) and Fire x0.5 taken (onSourceModifyAtk))

### water-compaction
- no finding.

### water-veil
- no finding.

### weak-armor
- no finding.

### well-baked-body
- [missing-handler] [med] No effect: Fire moves aren't absorbed and give no +2 Defense (Dachsbun).
  - ours: src/engine/data/abilities.ts:7974 — display_badge only.
  - PS: data/abilities.ts wellbakedbody.onTryHit — "if (target !== source && move.type === 'Fire') { if (!this.boost({ def: 2 })) { ... } return null;"
  - fix: absorb_damage Fire + the boost (needs the absorb-boost fix from motor-drive).
  - FIXED 58d983d

### white-smoke
- [wrong-scope] [med] Stat-drop blocking doesn't check who caused the drop: applyRuleResult calls evaluateStatStageReduction for any negative change (RuleEvaluator.ts:1272-1277; it computes isOpponentCaused at :1261 but only uses it for multiply_stat_stages). So White Smoke (and Clear Body, Full Metal Body, Hyper Cutter, Big Pecks, Keen Eye) also block self-inflicted drops such as Overheat's −2 SpA. Not traced whether move self-drops go through applyRuleResult — unsure for those; certain for rule-driven self drops.
  - ours: src/engine/data/abilities.ts:7991; src/engine/rules/RuleEvaluator.ts:1261-1277.
  - PS: data/abilities.ts whitesmoke.onTryBoost — "if (source && target === source) return;"
  - fix: only call evaluateStatStageReduction when isOpponentCaused.
  - FIXED 90d59d6

### wimp-out
- [missing-handler] [med] No effect: the engine's emergency_exit_active switch-out (turn/TurnShared.ts:263-280) is never enabled because the entry doesn't provide it.
  - ours: src/engine/data/abilities.ts:8013 — display_badge only.
  - PS: data/abilities.ts wimpout.onEmergencyExit — "if (!target.hp || target.hp > target.maxhp / 2 || originalHp <= target.maxhp / 2) return; ... target.switchFlag = true;"
  - fix: passive emergency_exit_active.
  - FIXED 27d06ce (same switch-out path as Emergency Exit)

### wind-power
- [missing-handler] [low] No effect: no Charge when hit by a wind move or when Tailwind starts (wind flag also unavailable, Global note 2).
  - ours: src/engine/data/abilities.ts:8030 — display_badge only.
  - PS: data/abilities.ts windpower.onDamagingHit / onSideConditionStart — "if (move.flags['wind']) { target.addVolatile('charge'); }" / "if (sideCondition.id === 'tailwind') { pokemon.addVolatile('charge');"
  - fix: on_attack_hit owner Target with a wind move group → apply charge; same on own-side Tailwind.
  - FIXED (Wave 7, git log "Badge-only abilities"): hit by a wind move -> Charged; Tailwind starting doesn't charge it yet

### wind-rider
- [missing-handler] [med] No immunity and no +1 Attack in practice: the rule needs flag "wind" (never present, Global note 2); Tailwind entry/start boost is absent.
  - ours: src/engine/data/abilities.ts:8047 — passive check_move_flag wind → multiply_damage 0.
  - PS: data/abilities.ts windrider.onTryHit / onStart — "if (target !== source && move.flags['wind']) { if (!this.boost({ atk: 1 }, target, target)) {" / "if (pokemon.side.sideConditions['tailwind']) { this.boost({ atk: 1 }, pokemon, pokemon);"
  - fix: absorb-style immunity with +1 Atk on a wind move group; on_enter_field / Tailwind-start +1 Atk.
  - PARTLY 87557c8/5f74e5a: wind flags exist and the immunity covers only the holder; the +1 Attack and Tailwind trigger are still missing
  - PARTLY 58d983d: wind absorb with +1 Atk done; the Tailwind / switch-in +1 Atk (onStart, onSideConditionStart) is still missing
  - FIXED f3abc2b (on_side_condition_start Tailwind and on_enter_field under Tailwind; wind absorb already worked)
- [wrong-scope] [med] Latent: once wind flags exist, the unscoped multiply_damage 0 would zero every wind move on the field (the holder's and foes' against anyone).
  - ours: src/engine/data/abilities.ts:8047.
  - PS: data/abilities.ts windrider.onTryHit — "if (target !== source && move.flags['wind'])" (holder as target only)
  - fix: add check_is_target (or move to absorb_damage).
  - FIXED 5f74e5a
  - FIXED 5eec6d6 (owner Target)

### wonder-guard
- [wrong-scope] [med] The on_damage_calculation rule has no check_is_target, and getPassiveDamageMultiplier also runs on_damage_calculation rules for every active Pokémon (CombatantProperties.ts:948, 1009-1015). So Shedinja's OWN non-super-effective attacks deal 0 damage (and so does every non-SE hit on the field while it's active).
  - ours: src/engine/data/abilities.ts:8072-8105.
  - PS: data/abilities.ts wonderguard.onTryHit — "if (target === source || move.category === 'Status' || move.id === 'struggle') return; ... if (target.runEffectiveness(move) <= 0 || !target.runImmunity(move)) {"
  - fix: add check_is_target; also exempt Struggle.
  - PARTLY 5eec6d6: owner Target; Struggle exemption left
  - FIXED 5632d10 (Struggle exempt)

### wonder-skin
- [missing-handler] [low] No effect: status moves aimed at the holder don't drop to 50% accuracy.
  - ours: src/engine/data/abilities.ts:8106 — display_badge only.
  - PS: data/abilities.ts wonderskin.onModifyAccuracy — "if (move.category === 'Status' && typeof accuracy === 'number') { return 50; }"
  - fix: accuracy hook: target property → status-move accuracy set to 50.
  - FIXED (Wave 7, git log "Badge-only abilities 2": a holder's passive set_accuracy, read by getHitAccuracy; Mold Breaker ignores it)

### zen-mode
- [missing-handler] [med] No effect: Darmanitan never changes to Zen Mode at ≤ 50% HP; lacks cantsuppress flags.
  - ours: src/engine/data/abilities.ts:8123 — display_badge only.
  - PS: data/abilities.ts zenmode.onResidual — "if (pokemon.hp <= pokemon.maxhp / 2 && !['Zen', 'Galar-Zen'].includes(pokemon.species.forme)) { pokemon.addVolatile('zenmode');"
  - fix: on_form_shift change_form (darmanitan-zen / darmanitan-galar-zen) at ≤ 50%, revert above 50% and on switch-out; unsuppressable + cannot_be_copied.
  - FIXED 0f04daf (also checked at turn start, PS only at the residual; HP does not change in between)

### zero-to-hero
- [missing-handler] [low] Lacks cantsuppress / no-copy flags (no unsuppressable / cannot_be_copied). The switch-out form change matches.
  - ours: src/engine/data/abilities.ts:8140.
  - PS: data/abilities.ts zerotohero.flags — "flags: { failroleplay: 1, noreceiver: 1, noentrain: 1, notrace: 1, failskillswap: 1, cantsuppress: 1, notransform: 1 },"
  - fix: add passive unsuppressable + cannot_be_copied.
  - FIXED (Wave 7, git log "Form abilities can't be suppressed": passive unsuppressable + cannot_be_copied)

## Summary

Checked 176 / 176 standard PS abilities m–z (all present in our file; 0 missing entries). The 4 PS-nonstandard extras (mega-sol, piercing-drill, spicy-spray = Future; mountaineer = CAP) were not audited. Findings: 139 (high 27, med 68, low 44). By tag: missing-handler 97, wrong-scope 23, extra-behaviour 11, wrong-value 6, unsure 1. All by inspection.

Cross-cutting root causes (fix these first, they clear many entries at once):
1. ~65 entries are `on_turn_start display_badge` only and have no battle effect (Global note). Several engine properties already exist but the official entry never provides them: bypass_abilities (mold-breaker/teravolt/turboblaze), multi_hit_parental_bond, type_changes_with_terrain (mimicry), perish_body_contact_trigger, emergency_exit_active (wimp-out), copy_ability_on_ally_faint (receiver/power-of-alchemy), poison_heal; and some properties have no consumer at all (shed_skin_cure, schooling_active, shields_down_active, regenerator_heal).
2. Official moves carry no flags (Global note 2): pulse/slicing/bite/recoil/wind/secondary-based abilities never fire; "contact" means "any physical move".
3. Unscoped passive multiply_damage rules (no check_is_attacker / check_is_target) also hit the holder's own attacks or foes' attacks: thick-fat, overgrow/torrent/swarm, wonder-guard, solid-rock, prism-armor, rocky-payload, steelworker, steely-spirit, transistor, sharpness, wind-rider.
4. Weather/terrain setters re-set their field every turn start (on_turn_start rule), so they never expire and always win weather wars.
5. Passive `modify_stat` never runs: motor-drive, sap-sipper, storm-drain absorb but never boost.
6. Status "Poisoned" doesn't match "badly poisoned" (ruleHelpers.ts:57-68): merciless, toxic-boost, poison-heal.
7. Ally status immunities are shared with the whole side (CombatantProperties.ts:1518-1555).

High findings:
- sturdy — survives any lethal hit at any HP, unlimited times (no full-HP check).
- thick-fat — no target scope: halves the holder's own Fire/Ice attacks and every Fire/Ice hit on the field.
- overgrow / torrent / swarm — no attacker scope: foes' Grass/Water/Bug moves get 1.5× into a low-HP holder.
- mold-breaker — no effect (bypass_abilities never provided); same for teravolt/turboblaze (med).
- sand-stream, snow-warning, misty-surge, psychic-surge, orichalcum-pulse — re-set weather/terrain every turn.
- orichalcum-pulse — no 1.33× Attack in sun.
- protosynthesis, quark-drive — no Paradox boosts.
- poison-heal — poison still hurts; toxic never heals.
- prankster — no Dark-type immunity to Prankster status moves.
- pixilate — no 1.2× boost (refrigerate med).
- magic-bounce — no effect.
- skill-link — multi-hit moves not forced to 5.
- supreme-overlord — no effect.
- sheer-force — 1.3× never applies (flag "secondary").
- sharpness, strong-jaw, mega-launcher, reckless — never trigger (missing move flags).
- purifying-salt (engine) — any ally's status immunities protect the whole side.
- water-bubble — no 2× Water / ½ Fire.

Unchecked or partly checked: ripen resist-berry halving; whether move self-drops reach applyRuleResult (white-smoke); truant mid-turn switch case; power-construct HP math (marked unsure); Utility Umbrella handling for weather-based abilities (engine-level, not traced).
