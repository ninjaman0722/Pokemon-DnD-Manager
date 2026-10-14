CHECKED: 245 MoveMechanics entries + 16 engine topics + 18 flag groups + Part 4 scan, FINDINGS: 112 (high 24, med 53, low 35)

# Moves: Showdown parity audit (read-only, by inspection)

App: `~/Projects/pokemon-dnd-app` @ 446cdd6. PS: `~/Projects/reference/pokemon-showdown` @ 1454689 (Gen 9 base `data/moves.ts`).
Standard set = PS moves minus isNonstandard CAP/LGPE/Custom/Future/Unobtainable/Gmax and minus Z/Max moves; `*` = isNonstandard 'Past'.
All findings are by inspection; nothing was run. PokéAPI field shapes were checked with live GETs of `pokeapi.co/api/v2/move/<id>` (close-combat, overheat, rapid-spin, toxic, poison-fang, struggle, frost-breath, stone-edge, bind, tri-attack, quick-attack, psychic-noise...).

**How move data flows (needed to read the findings):**
`fetchMoveData` (src/utils/pokeApi.ts:78-91) keeps `power, accuracy, pp, type, category, target, meta, stat_changes, flags`. The PokéAPI move JSON has **no `flags` field** (verified keys: accuracy, contest_*, damage_class, effect_*, generation, id, learned_by_pokemon, machines, meta, name, names, past_values, power, pp, priority, stat_changes, super_contest_effect, target, type), so `flags` is always `[]` and every flag check goes through `moveGroups.json` (ruleHelpers.ts:110-115).
Executor: `rules = moveData.triggers || translateMoveToRules(moveData)`; only if that is empty does it fall back to `MoveMechanics[id]` (TurnMoveExecutor.ts:169-172). Engine-code actions (`charge_move`, `multi_hit_move`, `ohko_move`, `fixed_damage_move`, `pivot_move`, `phaze_move`, `recharge_move`, `self_destruct_move`, `scatter_hazard_move`, `swap_stats_move`, `substitute_move`, `bypass_protection`, `bypass_semi_invulnerability`, `override_defending_stat`, `move_override`, `modify_priority`) are read straight from MoveMechanics by `getMoveAction` (TurnShared.ts:13-24) / DamageCalculator / getMovePassiveParams, whatever the translator returned.

---

## Part 2: engine interpretation of PokéAPI meta vs PS (affects every battle)

### priority (all moves)
- [missing-handler] [high] PokéAPI `priority` is never stored, so every official move runs at priority 0 (Quick Attack, Extreme Speed, Protect +4, Fake Out +3, Sucker Punch, Trick Room -7, Roar/Whirlwind -6, Counter -5...).
  - ours: src/utils/pokeApi.ts:78-91 returns no `priority`; CombatantProperties.ts:1150 `let priority = move.priority !== undefined ? move.priority : 0`; TurnPreviewCalculator.ts:95-96 sorts by that. Only Grassy Glide's `modify_priority` (MoveMechanics.ts:4479) and ability/item bonuses ever change it.
  - PS: data/moves.ts quickattack — "priority: 1,"; sim/battle.ts comparePriority sorts by `priority` before speed.
  - fix: add `priority: data.priority` to fetchMoveData (and to the DMBattlePage fallback object).
  - FIXED 87557c8

### critical-hit ratio (all damaging moves)
- [missing-handler] [high] Every hit uses the flat 1/24 crit chance. PokéAPI `meta.crit_rate` (high-crit moves = 1, Frost Breath/Storm Throw/Wicked Blow/Surging Strikes/Flower Trick = 6) is ignored, the `boost_critical_stage` action (items.ts:1092, 1150) has no reader, and there is no Focus Energy / Dire Hit / Super Luck stage. So high-crit moves crit at 4.2% instead of 12.5%, always-crit moves crit at 4.2% instead of 100%.
  - ours: TurnMoveExecutor.ts:637-642 `rollFor(..., { chance: BASE_CRIT_CHANCE })`; rolls.ts:102 `BASE_CRIT_CHANCE = 100 / 24`; no grep hit for `crit_rate`/`critRatio`/`boost_critical_stage` outside data.
  - PS: sim/battle-actions.ts getDamage — "critRatio = this.battle.clampIntRange(critRatio, 0, 4); … critMult = [0, 24, 8, 2, 1];" and "moveHit.crit = move.willCrit || false"; data/moves.ts stoneedge "critRatio: 2,", frostbreath "willCrit: true,".
  - fix: stage = 1 + meta.crit_rate (6 ⇒ always) + `boost_critical_stage` passives; chance = 100/[0,24,8,2,1][min(stage,4)] (stage ≥ 4 ⇒ 100, no roll).
  - FIXED 87557c8

### spread-move damage modifier
- [missing-handler] [high] No 0.75 multiplier when a move hits more than one target (Earthquake, Rock Slide, Heat Wave, Surf, Dazzling Gleam… in doubles). Spread moves do full damage to each target.
  - ours: absent (no `0.75`/`3072`/spread in DamageCalculator.ts, TurnMoveExecutor.ts, TurnPreviewCalculator.ts; `spread` group is only used to exempt moves from priority-block, CombatantProperties.ts:1204-1208).
  - PS: sim/battle-actions.ts modifyDamage — "if (move.spreadHit) {" … "const spreadModifier = this.battle.gameType === 'freeforall' ? 0.5 : 0.75;" with `spreadHit` set when "targets.length > 1 && !move.smartTarget".
  - fix: in calculateBaseRawDamage, `baseDamage = psModify(baseDamage + 2, 0.75)` when the move's resolved live target count > 1 (pass it from the executor), before weather.
  - FIXED 87557c8

### accuracy / evasion stages
- [wrong-value] [med] Accuracy and evasion stages are applied as two separate multipliers and rounded, not combined into one clamped stage with a truncated result. E.g. +2 acc vs −1 eva: PS stage +3 ⇒ ×2; ours (5/3)·(4/3) ⇒ ×2.22. `Math.round` instead of `trunc` also gives +1% at the edges.
  - ours: TurnMoveExecutor.ts:499-501 `Math.round(accuracy * getCombatantAccuracyMultiplier(actor) * getCombatantWeatherEvasion(target))`; CombatantProperties.ts:1076-1097 (separate `accEvaStageMultiplier` for each side).
  - PS: sim/battle-actions.ts hitStepAccuracy — "boost = this.battle.clampIntRange(boost - boosts['evasion'], -6, 6);" … "accuracy = this.battle.trunc(accuracy * (3 + boost) / 3);"
  - fix: stage = clamp(accStage − evaStage, −6, 6) → trunc(acc · (3+s)/3 or 3/(3−s)), then the passive ModifyAccuracy multipliers.
  - FIXED 50177e7
- [wrong-scope] [med] Never-miss moves and self-targeting status moves can miss. PokéAPI gives `accuracy: null` for Swift, Aerial Ace, Aura Sphere, Swords Dance, Recover…; ours turns that into 100 and still multiplies by the stage/evasion multipliers, so a target (or the user itself, for self-moves) with +evasion makes them miss.
  - ours: TurnMoveExecutor.ts:499 `(moveData.accuracy ?? 100) * …`; the roll is skipped only at exactly 100.
  - PS: data/moves.ts swift "accuracy: true,"; hitStepAccuracy — "(move.target === 'self' && move.category === 'Status' && !target.isSemiInvulnerable())" … "accuracy = true;"
  - fix: treat `accuracy == null` (and self-target status moves) as always-hit before any multiplier.
  - FIXED 50177e7

### OHKO moves (fissure, guillotine, horn-drill, sheer-cold)
- [wrong-value] [med] OHKO accuracy runs through the normal stage/evasion multipliers and ignores level: no "30 + (user level − target level)", no failure when the target's level is higher, no Sheer Cold 20% for non-Ice users or Ice-type immunity. The `non_ice_accuracy`/`target_immunity_type` params on the sheer-cold entry have no reader.
  - ours: TurnMoveExecutor.ts:499-508 (generic accuracy), 600-606 (only the Raid Boss block); DamageCalculator.ts:86-88 (damage = target HP); MoveMechanics sheer-cold `ohko_move{"base_accuracy":30,"non_ice_accuracy":20,"target_immunity_type":"ice"}` (params unread, grep).
  - PS: sim/battle-actions.ts hitStepAccuracy — "if (move.ohko) { // bypasses accuracy modifiers … accuracy = 30; if (move.ohko === 'Ice' && this.battle.gen >= 7 && !pokemon.hasType('Ice')) { accuracy = 20;" … "accuracy += (pokemon.level - target.level);" else "-immune".
  - fix: OHKO branch in the executor: skip stage multipliers, acc = base + level diff, fail if target level higher or (Ice OHKO and target is Ice).
  - FIXED 50177e7

### drain (meta.drain > 0)
- [wrong-value] [low] Drain heal is floored; PS rounds. Big Root is a floored ×1.3 instead of chainModify 5324/4096.
  - ours: RuleEvaluator.ts:842 `heal = Math.floor((dealt * pct) / 100)`; :846 `Math.floor(heal * 1.3)`.
  - PS: sim/battle.ts spreadDamage — "const amount = Math.round(targetDamage * effect.drain[0] / effect.drain[1]);"; data/items.ts bigroot onTryHeal "return this.chainModify([5324, 4096]);".
  - fix: Math.round for drain; apply Big Root as psModify(heal, 5324/4096).
  - FIXED 87557c8

### recoil (meta.drain < 0)
- [wrong-value] [high] Recoil is a flat number of HP, not a share of the damage dealt. The translator emits `deal_damage{damage_type:'Percent Damage Dealt', amount:'25'}`; `hpAmount` has no branch for that kind and returns `evaluateFormula('25')` = 25 HP. Take Down/Wild Charge always cost 25 HP, Double-Edge/Brave Bird/Flare Blitz 33, Head Smash/Light of Ruin 50, whatever the damage.
  - ours: PokeApiTranslator.ts:107-111; RuleEvaluator.ts:302-307 (`hpAmount` only handles fractions and 'Percent Max HP') and 805-814 (deal_damage).
  - PS: sim/battle-actions.ts applyRecoilDamage — "recoilDamage = this.battle.clampIntRange(Math.round(damageDealt * move.recoil[0] / move.recoil[1]), 1);" (called once with move.totalDamage).
  - fix: add a 'Percent Damage Dealt' branch to hpAmount: max(1, round(dealt·pct/100)); apply once per move on total damage. (Rock Head has no recoil block at all, abilities.ts:5627 is a badge only; that belongs to the abilities audit.)
  - FIXED 87557c8
- [missing-handler] [low] Struggle recoil is lost: PokéAPI encodes it as `meta.healing = -25` and the translator only reads `healing > 0`.
  - ours: PokeApiTranslator.ts:91.
  - PS: data/moves.ts struggle "struggleRecoil: true," → applyRecoilDamage "clampIntRange(Math.round(pokemon.baseMaxhp / 4), 1)".
  - fix: negative `meta.healing` ⇒ self damage round(maxHP·|healing|/100), min 1, ignoring Rock Head.
  - FIXED 5ace509 (MoveMechanics struggle: on_after_move direct deal_damage 1/4; floors where PS rounds)

### healing (meta.healing > 0)
- [wrong-value] [low] Heal is floor(maxHP·pct/100); PS rounds.
  - ours: PokeApiTranslator.ts:91-96 → RuleEvaluator.ts:306 `Math.floor(((t.max_hp || 0) * …) / 100)`.
  - PS: sim/battle-actions.ts moveHit — "this.battle.heal((this.battle.gen < 5 ? Math.floor : Math.round)(amount), target, source, move);"
  - fix: Math.round for move heals.
  - FIXED (Wave 7, git log "Move heals round"): PS heal moves carry restore_hp rounding Round (Math.round); ability / item heals still truncate (PS battle.heal); homebrew picks Rounding
- [missing-handler] [med] Weather-scaled heals always heal 50%: Synthesis/Moonlight/Morning Sun (sun 2/3, rain/sand/snow 1/4), Shore Up (sand 2/3), Floral Healing (Grassy 2/3), Life Dew/Jungle Healing 1/4. PokéAPI gives a flat `healing: 50`.
  - ours: PokeApiTranslator.ts:91-96; no MoveMechanics entry for synthesis/moonlight/morning-sun/shore-up.
  - PS: data/moves.ts synthesis onHit — "case 'sunnyday': case 'desolateland': factor = 0.667; break; case 'raindance': … case 'snowscape': factor = 0.25;"
  - fix: MoveMechanics entries with weather-conditioned restore_hp amounts.
  - PARTLY 0d2b677: Synthesis / Moonlight / Morning Sun / Shore Up / Floral Healing / Jungle Healing done (they healed nothing before); Life Dew still heals only the user
  - FIXED 9340cf3 (Life Dew heals all allies)

### stat changes (stat_changes + meta.category)
- [wrong-scope] [high] Self stat changes on damaging moves are applied to the target. The translator sends every `stat_changes` entry to the move's PokéAPI target and never reads `meta.category` ("damage-raise" = user, "damage-lower" = target). Close Combat lowers the foe's Def/SpD, Overheat/Draco Meteor/Leaf Storm lower the foe's SpA, Rapid Spin/Flame Charge/Trailblaze/Aqua Step raise the foe's Speed, Power-Up Punch/Meteor Mash raise the foe's Attack, and so on.
  - ours: PokeApiTranslator.ts:51 `targetStr = translateTarget(target)` ('selected-pokemon' ⇒ 'target'), 68-80 `modify_stat{target: targetStr}`. PokéAPI close-combat: target selected-pokemon, meta.category "damage-raise", stat_changes def −1, sp-def −1.
  - PS: data/moves.ts closecombat — "self: { boosts: { def: -1, spd: -1," ; overheat "self: { boosts: { spa: -2,".
  - fix: if `meta.category.name === 'damage-raise'` (or the move is a status move targeting the user) emit `target: 'self'`.
  - FIXED 87557c8
- [wrong-scope] [med] Those self effects are also marked `is_secondary: true`, so Sheer Force (`suppress_secondary_effects`, chanceApplies RuleEvaluator.ts:732) removes Close Combat/Overheat/Superpower drops and `check_move_secondary` (RuleEvaluator.ts:599-607, counts any `stat_changes`) treats them as secondary-effect moves. PS only treats `secondary`/`secondaries` as secondary; `self` drops stay.
  - ours: PokeApiTranslator.ts:52, 77.
  - PS: data/abilities.ts sheerforce onModifyMove — "if (move.secondaries && !move.hasSheerForceBoost) { delete move.secondaries;" … "move.hasSheerForce = true;" (closecombat has `self`, no `secondaries`).
  - fix: `is_secondary` only for target-side effects with chance < 100 or for `damage-raise` moves whose stat_chance < 100 (Power-Up Punch is a 100% `secondary.self` in PS; needs a short override list).
  - FIXED 87557c8

### status ailments (meta.ailment)
- [wrong-value] [high] Toxic badly poisons in PS; PokéAPI says `ailment: poison`, so ours gives regular poison (1/8 flat, never escalates). Same for Poison Fang (50% tox) and Malignant Chain (50% tox).
  - ours: PokeApiTranslator.ts:32 `case 'poison': return 'Poisoned';` (PokéAPI toxic: ailment "poison", min_turns/max_turns 15).
  - PS: data/moves.ts toxic "status: 'tox'," ; poisonfang "secondary: { chance: 50, status: 'tox',".
  - fix: map toxic/poison-fang/malignant-chain to 'Badly Poisoned' (MoveMechanics override, or `ailment==='poison' && meta.max_turns===15`).
  - FIXED 87557c8 (PS status 'tox' -> 'Badly Poisoned', which already escalates)
- [missing-handler] [high] PokéAPI ailments other than the six major ones plus confusion are dropped (`translateAilment` returns null): trap (Bind, Wrap, Fire Spin, Whirlpool, Sand Tomb, Clamp, Magma Storm, Infestation, Snap Trap, Thunder Cage), leech-seed, yawn, infatuation, perish-song, nightmare, torment, disable, heal-block, embargo, ingrain, no-type-immunity, tar-shot, silence, unknown (Tri Attack). Their MoveMechanics fallbacks are empty (bind, wrap, fire-spin, clamp, sand-tomb, magma-storm, infestation, snap-trap, thunder-cage, leech-seed, yawn, attract, perish-song, torment, heal-block, embargo, ingrain, tar-shot only −1 Spe), so these moves do nothing beyond damage.
  - ours: PokeApiTranslator.ts:27-37, 55-57; MoveMechanics.ts entries listed above have `actions: []`.
  - PS: data/moves.ts bind "volatileStatus: 'partiallytrapped'," ; leechseed "volatileStatus: 'leechseed'," ; triattack secondary onHit "const status = this.sample(['brn', 'par', 'frz']);".
  - fix: implement partiallytrapped / leechseed / yawn / attract / perishsong / healblock / embargo / ingrain / tarshot / triattack as statuses + MoveMechanics actions (see Part 4 list).
  - PARTLY 77cad30: Leech Seed, binding (partiallytrapped), Taunt, Encore, Torment, Disable done; yawn, attract, perishsong, healblock, embargo, ingrain, tarshot and Tri Attack left
  - FIXED 2619741: every PS status and every volatileStatus with an engine condition is applied from psMoves.json (major six, confusion, flinch, focusenergy, dragoncheer, leechseed, partiallytrapped, taunt, encore, torment, disable, attract, gastroacid, magiccoat; protect family, substitute, mustrecharge, charge and powertrick run through their engine actions). Still no engine condition (Wave 6): yawn, curse, destinybond, endure (no survive), ingrain, aquaring, magnetrise, smackdown (grounding), roost (type loss), healblock, imprison, helpinghand, followme/ragepowder (only the redirectMap path), minimize, defensecurl, noretreat, stockpile, lockedmove, uproar, glaiverush, saltcure, sparklingaria, syrupbomb, tarshot (only -1 Spe), and Tri Attack's secondary

### secondary-effect rolls
- [wrong-value] [med] All secondary effects of one move on one target share one roll key, so Fire/Ice/Thunder Fang's 10% status and 10% flinch always happen together or not at all; and multi-hit moves reuse the same key on every hit (PS rolls per secondary, per hit).
  - ours: RuleEvaluator.ts:743-745 `effectKey = willApplyEffect_${user.id}_${moveName}_on_${t.id}` (no effect or hit index).
  - PS: sim/battle-actions.ts secondaries — "for (const secondary of secondaries) { const secondaryRoll = this.battle.random(100);"; data/moves.ts firefang "secondaries: [ { chance: 10, status: 'brn', }, { chance: 10, volatileStatus: 'flinch', },".
  - fix: add the effect kind and hit index to the key (keep one key for stat changes that PS groups in one `boosts` object).
  - FIXED 7daed81 (secondaryRollKey per secondary and per hit)

### flinch
- [missing-handler] [high] Flinch is applied but has no effect: the translator adds status 'Flinched', but `StatusMechanics` has no flinch entry, so `checkImmobilization` never stops the flinched Pokémon. (Same for King's Rock / Razor Fang / Stench, which also apply 'Flinched'.)
  - ours: PokeApiTranslator.ts:83-87; data/statuses.ts keys (burn, burned, poison, poisoned, badly poisoned, bad_poison, asleep, sleep, frozen, freeze, infatuated, infatuation, paralyzed, paralysis, confused, confusion, substitute, boss): no flinch; TurnImmobilization.ts:75-93 runs `on_before_move` only from StatusMechanics.
  - PS: data/conditions.ts flinch — "duration: 1, onBeforeMovePriority: 8, onBeforeMove(pokemon) { this.add('cant', pokemon, 'flinch'); this.runEvent('Flinch', pokemon); return false;"
  - fix: add a `flinched` status with `on_before_move` ⇒ skip turn (+ Steadfast hook) that clears at end of turn.
  - FIXED 7daed81

### multi-hit hit count
- [wrong-value] [med] 2-5 hit moves: the DM picks a count on a stepper labelled "Roll for number of hits (2–5)" that defaults to 5. No percentages are shown, so the table will roll uniformly (25% each) or keep the max; PS is 35/35/15/15. Loaded Dice in PS makes it 4-5 (50/50); ours only raises the floor to its `min_hits`.
  - ours: battleSetup.ts:193-211 (`hitCount: maxHits`), DMBattlePage.tsx:749.
  - PS: sim/battle-actions.ts hitStepMoveHitLoop — "// 35-35-15-15 out of 100 for 2-3-4-5 hits  targetHits = this.battle.sample([2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5]);"
  - fix: make it a `rollFor` with `choices` weighted 35/35/15/15 (show the %), default 2 or unanswered; Loaded Dice ⇒ 4/5 at 50%.
  - FIXED a793e66 (rollFor choices with exact %; Loaded Dice 4/5 at 50%; the targeting banner shows the odds, no stepper)
- [missing-handler] [low] Loaded Dice doesn't affect Population Bomb (PS: 10 hits become 4-10); our `multi_hit_min` is applied only when max_hits is 5. (MoveMechanics `multi_hit_move` covers all 31 PS multihit moves with the right counts, so ignoring PokéAPI `meta.min_hits/max_hits` is not itself a mismatch.)
  - ours: battleSetup.ts:205-208.
  - PS: sim/battle-actions.ts hitStepMoveHitLoop — "if (targetHits === 10 && pokemon.hasItem('loadeddice')) targetHits -= this.battle.random(7);"
  - fix: for 10-hit moves with Loaded Dice, ask for 4-10.
  - FIXED (already f96fffd): Population Bomb with Loaded Dice asks for 4-10 hits (homebrewParity.test.ts multi_hit_min)
- [missing-handler] [med] Multi-accuracy moves (Triple Kick, Triple Axel, Population Bomb) use one accuracy roll for all hits; PS re-rolls each hit after the first and stops at the first miss. Triple Kick/Axel power escalation (10/20/30, 20/40/60) is also absent (no basePowerCallback equivalent).
  - ours: TurnMoveExecutor.ts:497-508 "One accuracy roll per target; every hit of a multi-hit move shares it".
  - PS: sim/battle-actions.ts — "// like this (Triple Kick)  if (target && move.multiaccuracy && hit > 1) {" … "if (accuracy !== true && !this.battle.randomChance(accuracy, 100)) break;"; data/moves.ts triplekick "basePowerCallback(pokemon, target, move) { return 10 * move.hit;".
  - fix: per-hit accuracy keys for `multiaccuracy` moves; BP = base × hit index.
  - FIXED a66d19e (per-hit accuracy keys, stop at the first miss, Skill Link / Loaded Dice skip; BP x hit for Triple Kick / Axel; the preview still shows flat power)

### contact flag
- [wrong-value] [high] Contact = "physical" everywhere, because PokéAPI has no flags. 76 standard physical moves that don't make contact are treated as contact (Earthquake, Rock Slide, Stone Edge, Bullet Seed, Icicle Spear, Rock Blast, Gunk Shot, Explosion, Seed Bomb, Pin Missile, Scale Shot, Dragon Darts, Psycho Cut, Ice Shard, Grav Apple…), and 7 special contact moves are not (Draining Kiss, Grass Knot, Petal Dance, Infestation, Electro Drift, Trump Card*, Wring Out*). This drives Rough Skin/Iron Barbs/Rocky Helmet, Static/Flame Body/Poison Point/Effect Spore, Tough Claws, Perish Body, Spiky Shield/Baneful Bunker/King's Shield/Silk Trap/Obstruct punishments.
  - ours: RuleEvaluator.ts:590 `if (expected === 'contact' && !(move.flags || []).length && norm(move.category) === 'physical') has = true;`; TurnMoveExecutor.ts:542 (protect punishments), 786 (Perish Body), 848 (contact recoil) use `category === 'physical'`.
  - PS: sim/battle.ts checkMoveMakesContact → `move.flags['contact']`; e.g. data/moves.ts earthquake "flags: { protect: 1, mirror: 1, nonsky: 1, metronome: 1 }," (no contact), drainingkiss "flags: { contact: 1, protect: 1, mirror: 1, heal: 1, metronome: 1 },".
  - fix: add a `contact` group (264 ids, generate from PS flags) and use `moveHasFlag(move,'contact')` in all four places. Non-contact physical list in Part 3.
  - FIXED 87557c8

### protect interaction
- [wrong-scope] [high] Any "protected" status blocks every move aimed at the holder, status moves included, unless the move has `bypass_protection`. PS: moves without the `protect` flag go through (Roar, Whirlwind, Block, Mean Look, Transform, Role Play, Psych Up, Sketch, Curse (Ghost), Feint, Shadow/Phantom Force, Hyperspace Hole/Fury, Hyper Drill, Mighty Cleave, Doom Desire, Future Sight, Play Nice, Tearful Look, Confide…, 36 standard ids, Part 3), and King's Shield/Obstruct/Silk Trap/Burning Bulwark don't block Status moves at all.
  - ours: TurnMoveExecutor.ts:535-539.
  - PS: sim/battle.ts checkMoveBypassesProtect — "if ((move.category !== 'Status' || blockStatus) && move.flags['protect'] && this.runEvent('HitProtect', attacker, defender, move)) { return false;"; kingsshield onTryHit "if (this.checkMoveBypassesProtect(move, source, target, false)) return;".
  - fix: `protect` group (or invert: `bypasses_protect` group from PS flags); for kingsshield/obstruct/silktrap/burningbulwark only block non-Status.
  - FIXED 87557c8
- [wrong-value] [med] Burning Bulwark has no punishment (PS burns contact attackers); the other punishments trigger on "physical", not contact (see contact finding).
  - ours: TurnMoveExecutor.ts:543-581 (branches for spiky-shield, baneful-bunker, kings-shield, silk-trap, obstruct only).
  - PS: data/moves.ts burningbulwark onTryHit — "if (this.checkMoveMakesContact(move, source, target)) { source.trySetStatus('brn', target, this.dex.getActiveMove('Burning Bulwark'));"
  - fix: add the burn branch; gate all five on contact.
  - FIXED 87557c8

---

## Part 3: moveGroups.json vs PS flags

Our engine only sees flags through moveGroups.json (PokéAPI has none). Generated by script from PS `Moves[*].flags` over the standard set (`*` = Past). Name heuristics in TurnMoveExecutor.ts:447-451 (bullet/ball/bomb) and :1181 (dance) noted where they change the result.

### group: powder (PS flags.powder: 8, ours 7)
- [missing-entry] [low] Missing: magicpowder (Grass types/Overcoat/Safety Goggles don't block it).
  - ours: moveGroups.json:2-10. PS: data/moves.ts magicpowder "flags: { protect: 1, reflectable: 1, mirror: 1, allyanim: 1, metronome: 1, powder: 1 },".
  - fix: add "magic-powder".
  - FIXED 87557c8 (PS flags.powder)

### group: sound (PS 32, ours 22)
- [missing-entry] [med] Missing: alluring-voice, confide, eerie-spell, heal-bell, howl, psychic-noise, supersonic, torch-song, chatter*, grass-whistle*. Soundproof/Punk Rock/Throat Spray/Liquid Voice miss these.
  - ours: moveGroups.json:11-34. PS: data/moves.ts supersonic "flags: { protect: 1, reflectable: 1, mirror: 1, sound: 1, bypasssub: 1, metronome: 1 },".
  - fix: add the 10 ids.
  - FIXED 87557c8 (PS flags.sound)

### group: bullet (+ ball group + name heuristic) (PS flags.bullet: 26, ours 10 in groups)
- [missing-entry] [med] Not in bullet/ball groups: acid-spray, electro-ball, energy-ball, gyro-ball, mist-ball, pyro-ball, rock-blast, seed-bomb, shadow-ball, sludge-bomb, syrup-bomb, weather-ball, egg-bomb*, ice-ball*, magnet-bomb*, mud-bomb*. The name heuristic (`ball`/`sphere`/`bomb`/`bullet-`) rescues all except **acid-spray and rock-blast**, which Bulletproof never blocks.
  - ours: moveGroups.json:35-48; TurnMoveExecutor.ts:449-451.
  - PS: data/moves.ts rockblast "flags: { protect: 1, mirror: 1, metronome: 1, bullet: 1 },"; acidspray "… bullet: 1 }".
  - fix: put all 26 PS bullet ids in one group and drop the name heuristic.
  - FIXED 87557c8 (PS flags.bullet; the name heuristic is gone for Bulletproof)
- [extra-behaviour] [low] Name heuristic blocks two non-bullet moves: bullet-punch (`startsWith('bullet-')`) and population-bomb (`includes('bomb')`).
  - ours: TurnMoveExecutor.ts:449, 451. PS: data/moves.ts bulletpunch "flags: { contact: 1, protect: 1, mirror: 1, punch: 1, metronome: 1 }," (no bullet).
  - fix: same as above.
  - FIXED 87557c8 (Bulletproof reads only flags.bullet; the ball/bomb name match only feeds the homebrew ball/bomb immunities)

### group: heal (PS flags.heal: 35, ours 20) — used for Triage, Heal Block
- [missing-entry] [med] Missing: bitter-blade, dream-eater, healing-wish, jungle-healing, leech-life, life-dew, lunar-blessing, lunar-dance, matcha-gotcha, parabolic-charge, revival-blessing, shore-up, swallow, heal-order*, purify*. Triage gives them no +3 (CombatantProperties.ts:1167-1169 checks the group or `move.triggers` restore_hp, but `moves_details` for official moves carries no translated triggers, so drain moves miss it too). Moot until priority is loaded (Part 2).
  - ours: moveGroups.json:92-96. PS: data/abilities.ts triage "onModifyPriority(priority, pokemon, target, move) { if (move?.flags['heal']) return priority + 3;".
  - fix: add the 15 ids.
  - FIXED 87557c8 (PS flags.heal)

### group: multihit (PS `multihit`: 31, ours 15)
- [missing-entry] [low] Missing from the group: arm-thrust, bone-rush, double-hit, dragon-darts, population-bomb, scale-shot, tachyon-cutter, tail-slap, triple-axel, triple-dive, triple-kick, twin-beam, barrage*, double-iron-bash*, dual-chop*, twineedle*. The group only feeds Parental Bond's "not multi-hit" check (TurnMoveExecutor.ts:1065-1066; `moveData.rules` is never set, so the first clause is dead), so Parental Bond adds a second hit to these.
  - PS: data/abilities.ts parentalbond onPrepareHit — "if (move.category === 'Status' || move.multihit || move.flags['noparentalbond'] || move.flags['charge'] ||"
  - fix: derive "is multi-hit" from MoveMechanics `multi_hit_move` (or add the ids).
  - FIXED 87557c8 (multihit derived from PS `multihit` and MoveMechanics multi_hit_move)

### group: self_destruct (PS `selfdestruct`: 7, ours 3)
- [extra-behaviour] [low] The group's only reader is Anticipation (RuleEvaluator.ts:1139, `check_self_destruct` defaults on), which shudders at Self-Destruct/Explosion/Misty Explosion. Gen 9 PS Anticipation only checks super-effective and OHKO moves. (Missing ids vs PS selfdestruct, for completeness: final-gambit, healing-wish, lunar-dance, memento.)
  - PS: data/abilities.ts anticipation onStart — "this.dex.getImmunity(moveType, pokemon) && this.dex.getEffectiveness(moveType, pokemon) > 0 ||" "move.ohko".
  - fix: default `check_self_destruct` to off for the official Anticipation.
  - FIXED (Wave 7, git log "Forewarn"): Anticipation's check_self_destruct is off for the official ability and off by default (PS checks only super-effective and OHKO moves); homebrew may still turn it on

### group: direct_damage (PS damageCallback/damage: 14, ours 17)
- [extra-behaviour] [low] Extra ids: bide* (PS: Bide uses `beforeMoveCallback`/condition, not damageCallback), guardian-of-alola* (Z-move, excluded set), shadow-half (not a PS move). Harmless unless a reader assumes fixed damage.
  - PS: data/moves.ts bide "beforeMoveCallback(pokemon) { if (pokemon.volatiles['bide']) return true; },".
  - FIXED (Wave 7, git log "Direct-damage moves"): bide, guardian-of-alola, shadow-half dropped from direct_damage; check_move_is_direct_damage also reads a homebrew move's own fixed_damage_move

### group: spread (PS targets allAdjacent/allAdjacentFoes: 77, ours 19)
- [missing-entry] [low] 58 spread moves missing (Hyper Voice, Dazzling Gleam, Muddy Water, Eruption, Water Spout, Snarl, Icy Wind ok, Make It Rain, Glacial Lance, Astral Barrage, Precipice Blades, Origin Pulse, Swift, Razor Leaf, Air Cutter, Bleakwind/Wildbolt/Sandsear/Springtide Storm, Clanging Scales, Breaking Swipe, Struggle Bug, Teeter Dance, Cotton Spore, Poison Gas…). Only read by the priority-block exemption (CombatantProperties.ts:1204-1208), which is itself extra-behaviour: PS Dazzling/Queenly Majesty/Armor Tail do block spread moves (data/abilities.ts dazzling onFoeTryMove "if ((source.isAlly(dazzlingHolder) || move.target === 'all') && move.priority > 0.1) {" — only `foeSide`/`all` targets are exempted, not spread targets). Severity low because priority is 0 for every official move today.
  - fix: drive spread from the PokéAPI `target` ('all-opponents', 'all-other-pokemon'), not a list; drop the priority-block exemption for spread.
  - FIXED 87557c8 (spread = more than one live target; the priority-block exemption now follows PS targets foeSide/all)

### group: field (PS side/field status moves: 44, ours 22)
- [missing-entry] [low] Missing: chilly-reception, court-change, fairy-lock, gravity, happy-hour, heal-bell, magic-room, magnetic-flux, perish-song, quick-guard, teatime, trick-room, wide-guard, wonder-room, aromatherapy*, crafty-shield*, flower-shield*, gear-up*, ion-deluge*, lucky-chant*, mat-block*, rototiller*. Only read by the priority-block exemption. Also lists `haze`, `snowscape` (fine) and `hail` (Past). 
  - PS: data/abilities.ts dazzling onFoeTryMove "if (move.target === 'foeSide' || (move.target === 'all' && !targetAllExceptions.includes(move.id))) {".
  - FIXED 87557c8 (field group removed; PS target decides the priority-block exemption)

### flags with NO group (so the engine never sees them on official moves)
- [missing-entry] [high] **contact** (264 PS ids): engine falls back to "physical" (Part 2). Physical non-contact (76): aquacutter, attackorder, aurawheel, barbbarrage, beakblast, beatup, bulldoze, bulletseed, diamondstorm, dragondarts, drumbeating, earthquake, explosion, feint, fissure, fling, flowertrick, freezeshock, fusionbolt, gigatonhammer, glaciallance, gravapple, gunkshot, hyperspacefury, iceshard, iciclecrash, iciclespear, ivycudgel, lastrespects, leafage, metalburst, mountaingale, orderup, payday, petalblizzard, pinmissile, poisonsting, poltergeist, precipiceblades, present, psychocut, pyroball, ragingfury, razorleaf, rockblast, rockslide, rockthrow, rocktomb, rockwrecker, sacredfire, saltcure, sandtomb, scaleshot, seedbomb, selfdestruct, skyattack, smackdown, spiritshackle, stoneedge, triplearrows, + Past: barrage, boneclub, bonemerang, eggbomb, landswrath, magnetbomb, magnitude, meteorassault, naturalgift, secretpower, shadowbone, spikecannon, thousandarrows, thousandwaves, twineedle. Special contact (7): drainingkiss, electrodrift, grassknot, infestation, petaldance, trumpcard*, wringout*.
  - ours: RuleEvaluator.ts:590. PS: sim/battle.ts checkMoveMakesContact — "if (move.flags['contact'] && attacker.hasItem('protectivepads')) {" … "return !!move.flags['contact'];"
  - FIXED 87557c8
- [missing-entry] [high] **punch** (24): bulletpunch, drainpunch, dynamicpunch, firepunch, focuspunch, hammerarm, headlongrush, icehammer, icepunch, jetpunch, machpunch, megapunch, meteormash, ragefist, shadowpunch, surgingstrikes, thunderpunch, wickedblow, + Past cometpunch, dizzypunch, doubleironbash, plasmafists, poweruppunch, skyuppercut. Iron Fist (abilities.ts:3562 `check_move_flag punch`) and Punching Glove never trigger.
  - PS: data/abilities.ts ironfist "if (move.flags['punch']) {" … "return this.chainModify([4915, 4096]);".
  - FIXED 87557c8
- [missing-entry] [high] **bite** (10): bite, crunch, firefang, icefang, jawlock, poisonfang, psychicfangs, thunderfang, + Past fishiousrend, hyperfang. Strong Jaw (abilities.ts:6842) never triggers.
  - PS: data/abilities.ts strongjaw "if (move.flags['bite']) { return this.chainModify(1.5);".
  - FIXED 87557c8
- [missing-entry] [high] **slicing** (25): aerialace, aircutter, airslash, aquacutter, behemothblade, bitterblade, ceaselessedge, crosspoison, furycutter, kowtowcleave, leafblade, mightycleave, nightslash, populationbomb, psyblade, psychocut, razorleaf, razorshell, sacredsword, secretsword, slash, solarblade, stoneaxe, tachyoncutter, xscissor. Sharpness (abilities.ts:6057) also checks flag `"slice"`, not PS's `slicing`.
  - PS: data/abilities.ts sharpness "if (move.flags['slicing']) { this.debug('Sharpness boost'); return this.chainModify(1.5);".
  - FIXED 87557c8
- [missing-entry] [med] **wind** (17): aeroblast, aircutter, bleakwindstorm, blizzard, fairywind, gust, heatwave, hurricane, icywind, petalblizzard, sandsearstorm, sandstorm, springtidestorm, tailwind, twister, whirlwind, wildboltstorm. Wind Rider (abilities.ts:8058) / Wind Power never trigger on moves.
  - PS: data/abilities.ts windrider "onTryHit(target, source, move) { if (target !== source && move.flags['wind']) {".
  - FIXED 87557c8
- [missing-entry] [med] **pulse** (7): aurasphere, darkpulse, dragonpulse, healpulse, originpulse, terrainpulse, waterpulse. Mega Launcher (abilities.ts:3991) never triggers.
  - PS: data/abilities.ts megalauncher "if (move.flags['pulse']) { return this.chainModify(1.5);".
  - FIXED 87557c8
- [wrong-value] [med] **dance** (12): handled by name (`includes('dance')`, TurnMoveExecutor.ts:1181). Rain Dance wrongly triggers Dancer; Aqua Step and Clangorous Soul don't.
  - PS: data/moves.ts aquastep "flags: { contact: 1, protect: 1, mirror: 1, dance: 1, metronome: 1 },"; raindance "flags: { metronome: 1 },".
  - fix: `dance` group with the 12 PS ids.
  - FIXED 87557c8
- [missing-entry] [high] **protect** (moves lacking it go through Protect in PS): 36 standard ids targeting others with no protect flag: afteryou, aromaticmist, block, coaching, confide, conversion2, curse, decorate, doodle, doomdesire, dragoncheer, feint, futuresight, helpinghand, howl, hyperdrill, hyperspacefury, hyperspacehole, junglehealing, lifedew, lunarblessing, meanlook, mightycleave, phantomforce, playnice, psychup, roar, roleplay, shadowforce, sketch, tearfullook, transform, whirlwind, + Past bestow, mirrormove, naturepower. Ours only exempts feint, hyperspace-hole/fury, phantom/shadow-force (MoveMechanics `bypass_protection`).
  - PS: sim/battle.ts checkMoveBypassesProtect (quoted in Part 2).
  - FIXED 87557c8
- [missing-entry] [low] **recoil** "flag" (Reckless, abilities.ts:5512 `flag_value: recoil`) has no group and PS has no such flag; PS Reckless reads `move.recoil || move.hasCrashDamage`. Reckless never triggers. (PS data/abilities.ts reckless "if (move.recoil || move.hasCrashDamage) {".) Fix: condition on meta.drain < 0 or the crash group.
  - FIXED 87557c8 (derived from PS recoil / hasCrashDamage)
- [missing-entry] [low] **secondary** "flag" (Sheer Force 1.3×, abilities.ts:6116) has no group, so Sheer Force never boosts while still deleting secondaries. (PS: sheerforce onBasePower "if (move.hasSheerForce || move.hasSheerForceBoost) return this.chainModify([5325, 4096]);".) Fix: use `check_move_secondary`. Reported here because it is a flag-vocabulary gap; the abilities auditor may also list it.
  - FIXED 87557c8 (Sheer Force uses check_move_secondary, PS hasSecondary)


---

## Part 1: MoveMechanics.ts entries vs PS data/moves.ts

245 entries checked. DOCS/moves_backlog.json lists 232 of the 245 MoveMechanics ids (all but psyshock, psystrike, secret-sword, flamethrower, protect, hurricane, twister, gust, thunder, earthquake, magnitude, surf, grassy-glide), so missing handlers on those entries are "(backlog)"; wrong-value/wrong-scope bugs (defog, spikes side, silk-trap, final-gambit…) are live bugs regardless. Out of scope: `sappy-seed` (PS isNonstandard LGPE) and `power-shift` (Unobtainable). Line numbers are MoveMechanics.ts unless stated. "Translator" = PokeApiTranslator rules built from PokéAPI meta (checked against the live PokéAPI JSON). Engine-wide issues from Part 2 (priority 0, crit table, recoil, contact, self-stat target, flinch) are not repeated per entry.

**Entries with no finding of their own** (behaviour matches PS by inspection, apart from Part 2 issues): psyshock, psystrike, secret-sword, flamethrower, substitute, earthquake, surf, magnitude*, double-slap*, comet-punch*, double-kick, fury-attack, twineedle*, pin-missile, spike-cannon*, barrage*, fury-swipes, bonemerang*, bone-rush, arm-thrust, bullet-seed, icicle-spear, rock-blast, double-hit, dual-chop*, tail-slap, gear-grind*, double-iron-bash*, dragon-darts, dual-wingbeat, triple-dive, twin-beam, tachyon-cutter, surging-strikes (crit: Part 2), whirlwind, roar, dragon-tail, circle-throw, teleport, u-turn, volt-switch, flip-turn, baton-pass (see low note), parting-shot, hyper-beam, blast-burn, hydro-cannon, frenzy-plant, giga-impact, rock-wrecker, roar-of-time, prismatic-laser, meteor-assault*, eternabeam*, seismic-toss, night-shade, psywave*, super-fang, natures-madness*, ruination, endeavor, fly, dig, dive, bounce, freeze-shock, ice-burn, razor-wind*, sky-attack, discharge, power-swap, guard-swap, heart-swap, speed-swap, power-trick (see note), noble-roar, parabolic-charge, explosion, self-destruct, stone-axe, ceaseless-edge, grassy-glide, feint, hyperspace-hole, guillotine, horn-drill, fissure, sheer-cold (OHKO accuracy: Part 2).

### silk-trap (274)
- [wrong-value] [high] Silk Trap never protects and lowers the user's own Speed. PokéAPI has `meta: null` but `stat_changes: [speed −1]`, so the translator returns a non-empty rule (`modify_stat Speed −1`, target 'self' because PokéAPI target is 'user', chance 100) and the executor never falls back to this entry's `apply_status "Silk Trap Protected"`.
  - ours: TurnMoveExecutor.ts:169-172 (`rules.length === 0` fallback only); PokeApiTranslator.ts:44-80.
  - PS: data/moves.ts silktrap — "volatileStatus: 'silktrap'," … condition onTryHit "if (this.checkMoveMakesContact(move, source, target)) { this.boost({ spe: -1 }, source, target, this.dex.getActiveMove(\"Silk Trap\"));" (the drop is on the contact attacker).
  - fix: let MoveMechanics rules win over (or merge with) translator rules; or skip translator stat_changes for protect-type moves.
  - FIXED 87557c8

### defog (2669)
- [wrong-value] [high] Defog puts Stealth Rock on the target's side instead of clearing hazards/screens. Entry has `scatter_hazard_move{"hazard":"Stealth Rock"}`, run on every hit (TurnMoveExecutor.ts:873-882). The −1 evasion comes from the translator and is correct.
  - PS: data/moves.ts defog onHit — "const removeTarget = ['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist', ...removeAll];" … "if (target.side.removeSideCondition(targetCondition)) {" (removeAll = spikes, toxicspikes, stealthrock, stickyweb, gmaxsteelsurge; also clears both sides' hazards and terrain).
  - fix: replace with a `clear_hazards` action (target side: hazards+screens; user side: hazards; clear terrain).
  - FIXED f217a2a (both sides' hazards, terrain, target evasion -1; screens aren't modelled yet, so there are none to clear)

### spikes (1679), toxic-spikes (2578), sticky-web (3232)
- [wrong-scope] [high] Hazards land on the user's own side. These are field moves, so DMBattlePage queues them with `targetIds: [attackerId]` (DMBattlePage.tsx:107-109); the executor then sets `hazardsKey` from `target.side` (TurnMoveExecutor.ts:877), which is the user's side.
  - PS: data/moves.ts spikes — "target: \"foeSide\"," "sideCondition: 'spikes',".
  - fix: for `opponents-field` moves use the opposing side, not `target.side`.
  - FIXED f217a2a (always the user's foe side)
- [missing-handler] [med] No layers: hazards are booleans (TurnShared.ts:398-404), so Spikes stays at 1 layer (PS up to 3: 1/8, 1/6, 1/4) and Toxic Spikes never reaches 2 layers (badly poison).
  - PS: data/moves.ts spikes condition onSideRestart — "if (this.effectState.layers >= 3) return false; this.add('-sidestart', side, 'Spikes'); this.effectState.layers++;"
  - fix: store a layer count; hazard damage/poison by layer (fields audit).
  - FIXED f217a2a

### stealth-rock (2726)
- [missing-handler] [med] Entry is empty, so using Stealth Rock does nothing (the DM can still toggle the hazard by hand in DMBattlePage).
  - PS: data/moves.ts stealthrock — "sideCondition: 'stealthrock'," "target: \"foeSide\",".
  - fix: `scatter_hazard_move{"hazard":"Stealth Rock"}` aimed at the foe side (after the spikes fix).
  - FIXED f217a2a

### court-change (3727)
- [wrong-value] [med] Court Change places Stealth Rock on the user's side (field move ⇒ target = user) instead of swapping side conditions.
  - PS: data/moves.ts courtchange onHitField — "const sideConditions = [ 'mist', 'lightscreen', 'reflect', 'spikes', 'safeguard', 'tailwind', 'toxicspikes', 'stealthrock', 'waterpledge', 'firepledge', 'grasspledge', 'stickyweb', 'auroraveil', …" then swaps them between sides.
  - fix: `swap_side_conditions` action.
  - FIXED f217a2a (swap_side_conditions: hazards and side conditions, f3abc2b)

### tidy-up (4311)
- [wrong-value] [med] Tidy Up places Stealth Rock on the user's side; it should remove all hazards from both sides and every Substitute. (+1 Atk/+1 Spe come from the translator and are right.)
  - PS: data/moves.ts tidyup onHit — "if (active.removeVolatile('substitute')) success = true;" … "if (side.removeSideCondition(sideCondition)) {" (spikes, toxicspikes, stealthrock, stickyweb, gmaxsteelsurge), then "return !!this.boost({ atk: 1, spe: 1 }, pokemon, pokemon, null, false, true) || success;"
  - fix: clear-hazards (both sides) + remove substitutes.
  - PARTLY f217a2a: hazards off both sides + Atk/Spe; Substitutes are not removed
  - FIXED eb02293 (Substitutes removed)

### magic-coat* (2015)
- [wrong-value] [med] Magic Coat places Stealth Rock on the user's side; it should bounce reflectable status moves back.
  - PS: data/moves.ts magiccoat condition onTryHit — "if (target === source || move.hasBounced || !move.flags['reflectable'] || target.isSemiInvulnerable()) {" … `this.actions.useMove(newMove, target, { target: source })`.
  - fix: remove the hazard action; implement a 1-turn `magiccoat` volatile using a `reflectable` group.
  - PARTLY f217a2a: no longer lays Stealth Rock; bouncing reflectable moves is not modelled
  - FIXED 2619741

### rapid-spin (1821)
- [missing-handler] [high] No hazard/trap/Leech Seed removal (entry empty); and the translator sends the +1 Speed to the target (Part 2 self-stat finding).
  - PS: data/moves.ts rapidspin onAfterHit — "if (pokemon.removeVolatile('leechseed')) {" … "const sideConditions = ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb', 'gmaxsteelsurge'];" … "if (pokemon.hp && pokemon.volatiles['partiallytrapped']) { pokemon.removeVolatile('partiallytrapped');"; secondary {chance: 100, self: {boosts: {spe: 1}}} (multi-line).
  - fix: on-hit action clearing the user's side hazards, partial trap and leech seed (skipped under Sheer Force).
  - PARTLY 87557c8: the +1 Speed now goes to the user (PS secondary.self); hazard/trap/Leech Seed removal is still missing
  - FIXED f217a2a (user side hazards, Leech Seed, binding; not under Sheer Force)

### mortal-spin (4222)
- [missing-handler] [med] Poisons (100%, right) but doesn't clear hazards/partial trap/Leech Seed like Rapid Spin.
  - PS: data/moves.ts mortalspin onAfterHit — same body as rapidspin ("if (pokemon.removeVolatile('leechseed')) {" … sideConditions list).
  - fix: share the Rapid Spin clear action.
  - FIXED f217a2a

### final-gambit (2953)
- [wrong-value] [high] Final Gambit deals 0 damage. `self_destruct_move` sets the user's HP to 0 before the hit loop (TurnMoveExecutor.ts:295-300), then `fixed_damage_move{user_hp}` returns `attacker.current_hp` = 0 (DamageCalculator.ts:111-112). It also faints the user even on a miss.
  - PS: data/moves.ts finalgambit — "damageCallback(pokemon) { const damage = pokemon.hp; pokemon.faint(); return damage;" `selfdestruct: "ifHit",`.
  - fix: snapshot the user's HP before fainting; for `ifHit` moves faint only after a hit.
  - FIXED 139e10a

### memento (1905), healing-wish (2365), lunar-dance (2787)
- [wrong-scope] [med] The user faints before the move resolves, even if it misses, is blocked (Protect, Good as Gold) or fails; PS faints only `ifHit`. Healing Wish / Lunar Dance never heal the replacement (no slot condition). Damp also blocks all three because Damp keys off `self_destruct_move` (TurnMoveExecutor.ts:136-159).
  - PS: data/moves.ts memento `selfdestruct: "ifHit",`; healingwish "slotCondition: 'healingwish'," condition onSwitchIn "target.heal(target.maxhp);" + cure status (lunardance also restores PP); data/abilities.ts damp "if (['explosion', 'mindblown', 'mistyexplosion', 'selfdestruct'].includes(effect.id)) {".
  - fix: `self_destruct_move{when:'ifHit'}`; add a healing-wish/lunar-dance slot heal on the next switch-in; restrict Damp to the four PS ids.
  - PARTLY 139e10a: faint only if it hits; Damp limited to the PS four; Healing Wish / Lunar Dance slot heal not modelled
  - FIXED 7283980 (Healing Wish / Lunar Dance: a side condition that heals + cures the next hurt or statused entrant, then ends; Lunar Dance's PP restore isn't modelled because the engine keeps no max PP)
  - FIXED 241a3af (Lunar Dance PP restore: restore_pp to max_pp / PS base PP)

### grudge* (2078)
- [wrong-value] [med] Grudge makes the user faint (`self_destruct_move`); `destiny_bond_move` has no reader. PS: user stays in; if it faints to a move, that move's PP drops to 0.
  - PS: data/moves.ts grudge condition onFaint — "if (effect.effectType === 'Move' && !effect.flags['futuremove'] && source.lastMove) {" … "source.moveSlots[…].pp = 0".
  - fix: remove `self_destruct_move`; add a `grudge` volatile.
  - PARTLY 139e10a: no longer faints the user; the grudge volatile (PP to 0) is not modelled
  - FIXED 388ceb6 (grudge volatile; the KOing move drops to 0 PP; cleared before the holder's next move)

### tera-blast (4158)
- [wrong-value] [high] Every Tera Blast lowers the target's Atk and SpA by 1. PokéAPI lists `stat_changes: [attack −1, special-attack −1]` (the Stellar self-drop) with `meta: null`, so the translator emits `modify_stat` on 'target' at 100%. PS applies the drop to the user and only when Terastallized Stellar.
  - ours: PokeApiTranslator.ts:68-80; entry 4158 is empty.
  - PS: data/moves.ts terablast onModifyMove — "if (pokemon.terastallized === 'Stellar') { move.self = { boosts: { atk: -1, spa: -1 } };"
  - fix: a MoveMechanics override that suppresses translator stats for tera-blast (and see the merge fix under silk-trap).
  - FIXED 87557c8 (no PokéAPI stat_changes any more; the Stellar self-drop needs Terastallization, out of scope)

### electro-shot (4362)
- [wrong-scope] [med] The +1 SpA goes to the target, on the hit turn: the translator turns PokéAPI `stat_changes: [special-attack +1]` (meta null) into `modify_stat` on 'target'. The entry's own self +1 rule is ignored (translator non-empty) and the charge has `stat_boost: null`, so the user never gets the boost. PS boosts the user on the charge turn (also when rain skips the charge).
  - PS: data/moves.ts electroshot onTryMove — "this.boost({ spa: 1 }, attacker, attacker, move); if (['raindance', 'primordialsea'].includes(attacker.effectiveWeather())) {".
  - fix: `charge_move{stat_boost:'special-attack'}` applied before the bypass check; drop the translator stat change.
  - PARTLY 87557c8: the +1 SpA now goes to the user (MoveMechanics rule), but still on the hit turn, not the charge turn
  - FIXED 832d1cd (charge-turn boost since 002907d; now skips the charge only in the effective rain / heavy rain, not under Cloud Nine / Air Lock)

### meteor-beam (3951)
- [wrong-value] [med] User gains +2 SpA instead of +1: +1 from `charge_move.stat_boost` on the charge turn (TurnMoveExecutor.ts:265-271) and +1 again from the entry's on-hit `modify_stat` (translator is empty for this move, so the entry's rules run). With Power Herb the charge boost is skipped (only the on-hit +1 remains).
  - PS: data/moves.ts meteorbeam onTryMove — "this.boost({ spa: 1 }, attacker, attacker, move);" (once, before the Power Herb check).
  - fix: remove the on-hit modify_stat; apply the charge boost before the bypass check.
  - FIXED 002907d (once on the charge turn, before the Power Herb check; Electro Shot and Geomancy fixed too)

### skull-bash* (1409)
- [wrong-value] [low] Same double boost as Meteor Beam: +1 Def on charge (stat_boost) and +1 Def again on hit.
  - PS: data/moves.ts skullbash onTryMove — "this.boost({ def: 1 }, attacker, attacker, move);"
  - fix: remove the on-hit modify_stat.
  - FIXED (Wave 7, git log "Move power modifiers": the on-hit +1 Def removed)

### geomancy* (3355)
- [wrong-value] [low] +4 SpA/SpD/Spe in total: +2 each on the charge turn (`stat_boost: geomancy_special`) and +2 each again on the second turn from the translator (PokéAPI stat_changes). PS boosts only once, on the execution turn.
  - PS: data/moves.ts geomancy — "boosts: { spa: 2, spd: 2, spe: 2, }," with onTryMove only charging (no boost call).
  - fix: drop `stat_boost` from the charge.
  - FIXED 002907d (with the Meteor Beam fix; re-checked in Wave 7: +2 SpA / SpD / Spe once)

### scale-shot (3912)
- [wrong-value] [med] +1 Speed per hit and no Defense drop. The entry's `modify_stat self speed +1` is an on_attack_hit rule, which runs once per hit (TurnMoveExecutor.ts:1034); PS applies −1 Def/+1 Spe once after the last hit.
  - PS: data/moves.ts scaleshot — "selfBoost: { boosts: { def: -1, spe: 1, }, },"
  - fix: an after-move (once) self boost of def −1, spe +1.
  - FIXED 87557c8

### body-press (3854)
- [missing-handler] [med] Entry is empty and no engine code reads `body-press`, so Body Press uses Attack instead of Defense.
  - PS: data/moves.ts bodypress — "overrideOffensiveStat: 'def',"
  - fix: an `override_attacking_stat{"stat":"defense"}` passive (mirror of override_defending_stat used by psyshock).
  - FIXED efecf5b (passive scale_by_stat defense; attack-step modifiers still apply to the swapped stat)

### thunder (484), hurricane (391)
- [missing-handler] [med] No weather accuracy: PS makes them never miss in rain and 50% accurate in sun.
  - PS: data/moves.ts thunder onModifyMove — "case 'raindance': case 'primordialsea': move.accuracy = true; break; case 'sunnyday': case 'desolateland': move.accuracy = 50;"
  - fix: weather-conditioned accuracy override passive.
  - FIXED e94441c (Blizzard in hail / snow too; Utility Umbrella not modelled)

### gust (429), twister (410)
- [missing-handler] [low] Hit Fly/Bounce users (bypass is right) but don't do double damage to them.
  - PS: data/moves.ts fly condition onSourceModifyDamage — "if (move.id === 'gust' || move.id === 'twister') { return this.chainModify(2);"
  - fix: `multiply_damage 2` when the target is semi-invulnerable flying.
  - FIXED (Wave 7, git log "Move power modifiers": a passive multiply_damage 2 on the move when the target is semi_invulnerable_flying)

### earthquake (539), magnitude* (558), surf (632), whirlpool (651)
- [missing-handler] [low] Hit Dig/Dive users but without PS's double damage.
  - PS: data/moves.ts dig condition onSourceModifyDamage — "if (move.id === 'earthquake' || move.id === 'magnitude') { return this.chainModify(2);"; dive — "if (move.id === 'surf' || move.id === 'whirlpool') { return this.chainModify(2);"
  - fix: as gust/twister.
  - FIXED (Wave 7, git log "Move power modifiers": Earthquake / Magnitude vs underground, Surf / Whirlpool vs underwater)

### smack-down (448), thousand-arrows* (503)
- [missing-handler] [med] Hit airborne targets but don't ground them (no `smackdown` volatile: removes Flying immunity/Levitate/Magnet Rise, cancels Fly/Bounce). Both entries also contain the same rule twice (harmless duplicate).
  - PS: data/moves.ts smackdown — "volatileStatus: 'smackdown'," condition onStart "if (pokemon.removeVolatile('fly') || pokemon.removeVolatile('bounce')) {".
  - fix: a `grounded` volatile read by isCombatantLevitating.
  - PARTLY 63c1d76: grounding volatile (is_grounded, only on airborne targets) done; cancelling Fly / Bounce / Magnet Rise and the duplicate rule left
  - FIXED 4d599fb (Fly / Bounce cancelled, duplicate rule removed; Magnet Rise / Telekinesis have no volatile in the engine yet, so nothing to cancel)

### solar-beam (1247), solar-blade (3414)
- [missing-handler] [low] No half power in rain/sand/hail/snow.
  - PS: data/moves.ts solarbeam onBasePower — "const weakWeathers = ['raindance', 'primordialsea', 'sandstorm', 'hail', 'snowscape'];" … "return this.chainModify(0.5);"
  - fix: weather-conditioned multiply_base_power 0.5.
  - FIXED (Wave 7, git log "Move power modifiers": multiply_base_power 0.5 in rain / sand / hail / snow)

### roost (365)
- [missing-handler] [med] Heal is right (translator), but the user keeps its Flying type for the turn; the entry's own rules are skipped because the translator returns the heal.
  - PS: data/moves.ts roost — "self: { volatileStatus: 'roost', }," condition "onType(types, pokemon) { this.effectState.typeWas = types; return types.filter(type => type !== 'Flying');"
  - fix: a 1-turn `roost` volatile that removes Flying.
  - FIXED 63c1d76 (1-turn roost volatile; pure Flying -> Normal)

### protect (76), detect (109), spiky-shield (142), baneful-bunker (175), kings-shield* (208), burning-bulwark (241), obstruct* (307), max-guard* (3602)
- [missing-handler] [med] No consecutive-use penalty: Protect variants always succeed (no grep hit for stall/consecutive). PS: each successive use succeeds with 1/3^n chance (Stall condition). Burning Bulwark and contact/Status issues: Part 2. Max Guard (Past) entry is empty.
  - PS: data/moves.ts protect — "stallingMove: true," "onPrepareHit(pokemon) { return !!this.queue.willAct() && this.runEvent('StallMove', pokemon);"; data/conditions.ts stall "counterMax: 729," "const success = this.randomChance(1, counter);".
  - fix: track a stall counter; `rollFor` 1/3^n on repeat use; fail if the user moves last.
  - FIXED f3abc2b (stall volatile: DM roll 1 in 3/9/27..729, stall_<id>; fails if nobody is left to act; Protect lasts one turn)

### endure (1730)
- [missing-handler] [med] Empty: Endure does nothing (no survive-at-1-HP volatile; stall counter too).
  - PS: data/moves.ts endure condition onDamage — "if (effect?.effectType === 'Move' && damage >= target.hp) { this.add('-activate', target, 'move: Endure'); return target.hp - 1;"
  - fix: 1-turn status with `survive_fatal_hit`.
  - PARTLY f3abc2b: the stall counter applies; surviving at 1 HP is still missing
  - FIXED 50675a7 (Endure volatile, survive_fatal_hit for one turn)

### counter (1203), mirror-coat (1833)
- [missing-handler] [med] Empty and not in the fixed-damage path (`isFixedDamageMove` only reads MoveMechanics, DamageCalculator.ts:41-44), so they run as normal 0-power moves instead of returning 2× the physical/special damage taken this turn. (metal-burst and comeuppance have no entry at all: Part 4.)
  - PS: data/moves.ts counter — "damageCallback(pokemon) { if (!pokemon.volatiles['counter']) return 0; return pokemon.volatiles['counter'].damage || 1;" condition onDamagingHit "if (!source.isAlly(target) && this.getCategory(move) === 'Physical') { this.effectState.slot = source.getSlot(); this.effectState.damage = 2 * damage;"
  - fix: record last physical/special damage taken per turn; fixed_damage_move types `counter`/`mirror_coat`.
  - FIXED c647f63 (returned_hit fixed damage; Metal Burst too; no redirect to the attacker: the DM picks the target)

### bind (1013), wrap (1086), fire-spin (1270), clamp* (1397), sand-tomb (2189), whirlpool (651), magma-storm (2804), infestation (3378), snap-trap* (3866), thunder-cage (4089)
- [missing-handler] [high] No partial trapping: no 4-5 turn 1/8 HP residual, no switch prevention (PokéAPI `ailment: trap` is dropped by the translator, entries are empty).
  - PS: data/moves.ts bind "volatileStatus: 'partiallytrapped',"; data/conditions.ts partiallytrapped "duration: 5, durationCallback(target, source) { if (source?.hasItem('gripclaw')) return 8; return this.random(5, 7);" and onResidual "this.damage(pokemon.baseMaxhp / this.effectState.boundDivisor);" (8, or 6 with Binding Band).
  - fix: `partiallytrapped` status (roll 4/5 turns, 1/8 residual, trap) applied on hit.
  - FIXED 77cad30

### leech-seed (1235)
- [missing-handler] [high] Empty, and PokéAPI `ailment: leech-seed` is dropped: Leech Seed does nothing.
  - PS: data/moves.ts leechseed "volatileStatus: 'leechseed'," condition onResidual "const damage = this.damage(pokemon.baseMaxhp / 8, pokemon, target);" … "this.heal(damage, target, pokemon);"; onTryImmunity "return !target.hasType('Grass');".
  - fix: `leech_seed` status with residual drain to the seeder's slot; Grass immunity.
  - FIXED 77cad30 (1/8 to the seeder's slot at residual 8; Grass immune; Big Root)

### mean-look (1742), block (2262), spider-web* (1643), spirit-shackle (3402), anchor-shot* (3437), thousand-waves* (3390), jaw-lock (3614), octolock* (3715), fairy-lock (3306), no-retreat (3638)
- [missing-handler] [med] No "can't switch" trapping (Octolock's −1 Def/SpD residual and Jaw Lock's mutual trap included). No Retreat's stat raise comes from the translator; its self-trap is missing.
  - PS: data/moves.ts meanlook onHit — "return target.addVolatile('trapped', source, move, 'trapper');"; spiritshackle "secondary: { chance: 100, onHit(target, source, move) { if (source.isActive) target.addVolatile('trapped', source, move, 'trapper');".
  - fix: a `trapped` status that blocks switching (Ghost types immune), applied by these moves.
  - PARTLY 7f81140: Trapped volatile for Mean Look, Block, Spider Web, Spirit Shackle, Anchor Shot, Thousand Waves, Jaw Lock, No Retreat; Octolock with its drops; Fairy Lock left
  - FIXED 866a84b (Fairy Lock: a 2-turn field condition kept on both sides, set_side_condition side 'Both Sides'; prevents_switch, Ghost / Shed Shell exempt)

### focus-energy (1344), dragon-cheer (4436)
- [missing-handler] [med] Empty; there is no crit stage to raise (Part 2).
  - PS: data/moves.ts focusenergy condition onModifyCritRatio — "return critRatio + 2;"; dragoncheer "return critRatio + (this.effectState.hasDragonType ? 2 : 1);"
  - fix: after the crit-stage fix, a volatile adding +2 (+1/+2 for Dragon Cheer).
  - FIXED 87557c8 (PS volatileStatus focusenergy/dragoncheer -> statuses read by getCritChance)

### charge (1922)
- [missing-handler] [low] +1 SpD is right; the user doesn't get the 'Charged' status, so its next Electric move isn't doubled (the executor already consumes 'Charged' on Electric moves, TurnMoveExecutor.ts:1167-1175).
  - PS: data/moves.ts charge "volatileStatus: 'charge'," condition onBasePower "if (move.type === 'Electric') { this.debug('charge boost'); return this.chainModify(2);"
  - fix: apply status 'Charged' (and check the status doubles Electric damage).
  - FIXED (Wave 7, git log "Move power modifiers": Charge gives 'Charged', a status passive multiply_base_power 2 for Electric moves; Charge itself doesn't use it up)

### stockpile (1857), spit-up (1869), swallow (1881)
- [missing-handler] [low] Stockpile's +1 Def/SpD comes from the translator but there is no stockpile counter, so Spit Up has 0 power and Swallow always heals 25% (PokéAPI `healing: 25`).
  - PS: data/moves.ts spitup "basePowerCallback(pokemon) { if (!pokemon.volatiles['stockpile']?.layers) return false; return pokemon.volatiles['stockpile'].layers * 100;"; swallow onHit "const healAmount = [0.25, 0.5, 1];".
  - fix: stockpile layers volatile; power/heal from layers; remove boosts on use.
  - FIXED (Wave 7, git log "Stockpile": volatile Stockpile with layers (StatusDurations max_layers 3), [user.status.stockpile.layers], check_status_value; Spit Up 100 BP per layer, Swallow modify(maxhp, 1/4 | 1/2 | 1); both fail without it and take the boosts back)


### triple-kick (1623), triple-axel (4029), population-bomb (4170)
- [missing-handler] [med] Per-hit accuracy and power escalation: see Part 2 (multi-accuracy).
  - PS: data/moves.ts tripleaxel "basePowerCallback(pokemon, target, move) { return 20 * move.hit;" "multiaccuracy: true,".
  - FIXED a66d19e

### water-shuriken (3318)
- [wrong-scope] [low] The Ash-Greninja override checks species only; PS also requires the Battle Bond ability and not transformed.
  - PS: data/moves.ts watershuriken basePowerCallback — "if (pokemon.species.name === 'Greninja-Ash' && pokemon.hasAbility('battlebond') && !pokemon.transformed) { return move.basePower + 5;"
  - fix: add a `check_ability battle-bond` condition.
  - FIXED (Wave 7, git log "Water Shuriken"): the move_override also needs check_ability battle-bond and transformed False

### shed-tail (4263)
- [wrong-value] [med] The substitute gets HP = the cost (floor(maxHP/2)); PS charges ceil(maxHP/2) and the substitute has floor(maxHP/4). The HP check also uses floor instead of ceil.
  - ours: TurnMoveExecutor.ts:316-329 (`actor.substitute_hp = subCost`).
  - PS: data/moves.ts shedtail onTryHit — "if (source.hp <= Math.ceil(source.maxhp / 2)) {"; onHit "this.directDamage(Math.ceil(target.maxhp / 2));"; substitute condition onStart "this.effectState.hp = Math.floor(target.maxhp / 4);"
  - fix: cost = ceil(maxHP/2), sub HP = floor(maxHP/4).
  - FIXED 133bbd6

### mind-blown* (3553)
- [wrong-value] [low] Recoil floor(maxHP/2) vs PS round(maxHP/2), and it ignores Magic Guard (direct HP subtraction).
  - ours: TurnMoveExecutor.ts:303-312.
  - PS: data/moves.ts mindblown — "this.damage(Math.round(source.maxhp / 2), source, source, this.dex.conditions.get('Mind Blown'));" (`damage`, so Magic Guard blocks it).
  - fix: Math.round; skip under magic_guard.
  - FIXED (already: round(maxhp / 2), Magic Guard blocks it; re-checked in Wave 7)

### misty-explosion (3993)
- [missing-handler] [low] No 1.5× power on Misty Terrain when the user is grounded.
  - PS: data/moves.ts mistyexplosion onBasePower — "if (this.field.isTerrain('mistyterrain') && source.isGrounded()) { this.debug('misty terrain boost'); return this.chainModify(1.5);"
  - fix: terrain-conditioned multiply_base_power.
  - FIXED (Wave 7, git log "Move power modifiers")

### phantom-force (783), shadow-force (836), hyperspace-hole (719), hyperspace-fury* (751), feint (687)
- [missing-handler] [low] They bypass Protect but don't remove it (PS `breaksProtect` lifts protect/Wide Guard/Quick Guard for the rest of the turn). Hyperspace Fury's −1 Def goes to the target (Part 2) and it isn't limited to Hoopa-Unbound.
  - PS: sim/battle-actions.ts — "if (move.breaksProtect) {" … "'banefulbunker', 'burningbulwark', 'kingsshield', 'obstruct', 'protect', 'silktrap', 'spikyshield'," … "if (target.removeVolatile(effectid)) broke = true;"
  - fix: strip protected statuses from the target when these hit.
  - PARTLY 87557c8: breaksProtect lifts the target's protection and Hyperspace Fury's -1 Def is the user's (PS self); the Hoopa-Unbound limit and Wide/Quick Guard are still missing
  - FIXED a97bcb3: breaksProtect also lifts Quick / Wide Guard, Crafty Shield and Mat Block; Hyperspace Fury fails unless the user is Hoopa-Unbound

### psychic-noise (4460)
- [missing-handler] [low] Empty and PokéAPI meta is null: no 2-turn Heal Block.
  - PS: data/moves.ts psychicnoise — "secondary: { chance: 100, volatileStatus: 'healblock', },"
  - fix: apply a 2-turn heal-block status (needs heal_block support).
  - FIXED (already: PS secondary volatileStatus healblock through ShowdownMoveRules; re-checked in Wave 7)

### tar-shot (3650)
- [missing-handler] [low] −1 Speed only; no Fire-weakness doubling (PokéAPI `ailment: tar-shot` dropped).
  - PS: data/moves.ts tarshot condition onEffectiveness — "if (move.type !== 'Fire') return;" … "return typeMod + 1;"
  - fix: a `tar_shot` status that adds one Fire effectiveness step.
  - FIXED (Wave 7, git log "Stockpile": volatile Tar Shot, passive extra_weakness Fire read by typeMultiplierIgnoringImmunity)

### stuff-cheeks (3626)
- [missing-handler] [low] +2 Def from the translator, but it doesn't need or eat a held Berry.
  - PS: data/moves.ts stuffcheeks onTry — onTry "return source.getItem().isBerry;"; onHit "if (!this.boost({ def: 2 })) return null;" "pokemon.eatItem(true);"; onDisableMove "if (!pokemon.getItem().isBerry) pokemon.disableMove('stuffcheeks');".
  - fix: condition on a held berry; consume it.
  - FIXED (Wave 7, git log "Stuff Cheeks"): MoveMechanics passive move_fails on check_held_item "No Berry" (new operators A Berry / No Berry), +2 Def, eat_berry self; greyed out in the pickers (disabledMoveReason reads a move passive with disable_move). Before, it did nothing (the old translator is gone)

### wild-charge (3024), head-charge* (3084)
- [extra-behaviour] [low] `recoil_damage` action has no reader (dead data); recoil comes from the translator (flat-HP bug, Part 2).
  - PS: data/moves.ts wildcharge "recoil: [1, 4],".
  - fix: delete the dead action or make it the single source of recoil.
  - PARTLY 87557c8: recoil now comes from PS recoil [1, 4] on damage dealt; the dead recoil_damage action is still in the data
  - FIXED (Wave 7, git log "Wild Charge": the dead recoil_damage entries for Wild Charge / Head Charge are deleted; recoil is PS recoil [1, 4])

### baton-pass (1790)
- [missing-handler] [low] Passes stat stages and Substitute only; PS also passes confusion, Focus Energy, Leech Seed, Curse, Ingrain, Aqua Ring, Perish count, Magnet Rise, trapping, etc.
  - PS: data/moves.ts batonpass — "selfSwitch: 'copyvolatile',"; sim/pokemon.ts copyVolatileFrom copies volatiles flagged by `noCopy !== true`.
  - fix: copy volatile statuses that aren't `noCopy`.
  - FIXED (Wave 7, git log "Baton Pass"): it passed nothing at all in play (the replacement ignored the queue entry). resolveTurn puts `passed` {stat_stages, volatiles minus PS noCopy (BATON_PASS_NO_COPY), substitute_hp} on the Baton Pass / Shed Tail entry; passedState (battleSetup) gives the replacement those fields; DMBattlePage writes them

### power-trick (2473)
- [wrong-scope] [low] Swaps `stats.attack/defense` permanently on the combatant (and re-swaps on every use); PS uses a volatile that ends on switch-out. Same pattern for speed-swap (raw stats).
  - PS: data/moves.ts powertrick "volatileStatus: 'powertrick'," condition onRestart "pokemon.removeVolatile('Power Trick');" (it is a volatile, so switching out ends it).
  - fix: store the swap as a volatile that revertCombatantState undoes.
  - FIXED (Wave 7, git log "Power Trick"): swap_stats_move swaps stored_stats (getEffectiveStat reads them; they end on switch-out, using it again swaps back); Power Shift is Attack / Defense only (PS gen 9), Speed Swap swaps stored Speed. Before, all three wrote an unused `stats` field and did nothing

### Entries that are empty stubs (no rule, no engine code) — [missing-handler] (backlog: all 108 empty entries are listed in DOCS/moves_backlog.json)
Each line: ids — PS behaviour (PS data/moves.ts key + decisive field). Severity in brackets. Ours: the entry has `on_attack_hit` with `actions: []`; grep shows no engine code for the id.
- [med] taunt (1943) — "volatileStatus: 'taunt'," condition onDisableMove disables Status moves, 3 turns.
  - FIXED 77cad30
- [med] torment (1893), embargo* (2437), heal-block* (2461), telekinesis* (2828), magnet-rise (2628) — volatiles: torment "onDisableMove … pokemon.disableMove(pokemon.lastMove.id)"; magnetrise "onImmunity(type) { if (type === 'Ground') return false;" duration 5.
  - PARTLY 77cad30: torment done; embargo, heal block, telekinesis, magnet rise left
  - PARTLY a3d9bdc: embargo done too; heal block, telekinesis, magnet rise left
  - FIXED ca4c27e (Heal Block / Psychic Noise, Magnet Rise; Telekinesis is a Past move, not done)
- [med] yawn (2034) — "volatileStatus: 'yawn'," condition duration 2, onEnd "target.trySetStatus('slp', this.effectState.source);".
  - FIXED 68f28f6 (verified: MoveConditions.test.ts Yawn; fails on statused / sleep-immune targets, sleeps at the end of the next turn)
- [med] attract (1754) — "volatileStatus: 'attract'," onBeforeMove "if (this.randomChance(1, 2)) { this.add('cant', pokemon, 'Attract'); return false;". (translator drops PokéAPI `infatuation`)
  - FIXED 2619741
- [med] curse (1655) — Ghost: "this.directDamage(source.maxhp / 2, source, source);" + 1/4 residual on target; non-Ghost (onModifyMove): "move.self = { boosts: { spe: -1, atk: 1, def: 1 } };".
  - FIXED 68f28f6 (verified: MoveConditions.test.ts Curse; Ghost pays trunc(maxhp/2), 1/4 residual; non-Ghost boosts)
- [med] perish-song (1698) — onHitField adds 'perishsong' (3-turn count) to every active Pokémon without Soundproof. Only Perish Body sets the status in our engine (TurnMoveExecutor.ts:784-808).
  - FIXED 68f28f6 (verified: MoveConditions.test.ts Perish Song; count 3 after the turn, Soundproof spared, faints at 0)
- [med] wish (1979) — "slotCondition: 'Wish'," onResidual heals "this.effectState.hp" = half the user's max HP at end of next turn.
  - FIXED d4c237b (side condition, turns 2, value = floor(maxhp/2); heals the source or whoever took its place at residual 4)
- [med] aqua-ring (2616), ingrain (2003) — residual "this.heal(pokemon.baseMaxhp / 16);" (Ingrain also traps, grounds).
  - FIXED 0f6ebd6 (statuses with on_turn_end restore_hp 1/16 at residual 6 / 7; Ingrain prevents_switch + is_grounded + block_forced_switch; drain_heal = Big Root)
- [med] safeguard (1778), mist (1174), aurora-veil (3492), wide-guard (2816), quick-guard (2888), crafty-shield* (3294), mat-block* (3208) — side conditions (aurora veil onAnyModifyDamage "return this.chainModify([2732, 4096])" in hail/snow only; wideguard blocks spread moves for the turn). The DM can set some field effects by hand; the moves themselves do nothing.
  - PARTLY 3f7d17a: Safeguard, Mist, Aurora Veil (and Reflect / Light Screen) are side conditions; Wide Guard, Quick Guard, Crafty Shield, Mat Block left
  - PARTLY 4bc907e: Wide Guard, Quick Guard, Crafty Shield done too; Mat Block left (needs the first-turn check, Wave 6 Fake Out group)
  - FIXED c5c8588 (Mat Block: one-turn side guard + first-turn move_fails; all seven done)
- [med] gravity (2353), chilly-reception (4299), teatime (3703) — pseudoWeather 'gravity' (accuracy ×5/3, grounds all, 5 turns); chillyreception "weather: 'snowscape'," + "selfSwitch: true,"; teatime eats every active Pokémon's Berry.
  - PARTLY b77d97f: Gravity done (field condition on both sides); Chilly Reception, Teatime left
  - FIXED be83b30 (Chilly Reception pivot_move + PS weather; Teatime eat_berry on everyone)
- [med] trick (1955), switcheroo (2640) — onHit swaps held items ("source.setItem(yourItem)"…).
  - FIXED 8aa5b40 (pickpocket_steal swap; Sticky Hold blocks)
- [med] gastro-acid (2492), worry-seed (2566), simple-beam (2864), entrainment (2876), role-play (1967), skill-swap (2066), core-enforcer* (3468) — ability set/suppress; ours only checks the unsuppressable/cannot_be_copied blocks (TurnMoveExecutor.ts:523-533), never changes the ability.
  - PARTLY 2619741: Gastro Acid suppresses the ability; the ability-changing moves are still stubs
  - FIXED 1be7e75 (set_ability; Core Enforcer = gastro-acid if has_acted; the new ability does not fire its on-entry effect)
- [med] soak (2840), reflect-type (2941), magic-powder (3671) — type change ("target.setType('Water')").
  - FIXED 67ddc9d (set_type Replace / Copy Target; Arceus / Silvally fail via check_species)
- [med] transform (1514) — onHit "return pokemon.transformInto(target);" (our Imposter path has a transform action, but the move doesn't use it).
  - FIXED 67ddc9d (transform action, shared transformInto with Imposter)
- [low] acupressure (2394) — raises a random stat by 2 (DM pick list).
  - FIXED (Wave 7, git log "Acupressure"): boost_random_stat include_accuracy_evasion (+2, accuracy / evasion included, fails when all are +6; the table picks)
- [low] spite (1667) — "target.deductPP(move.id, 4)".
  - FIXED (already c502723, Wave 6 move handlers: deductPP 4; tests in Wave6MoveHandlers.test.ts)
- [med] metronome (1368), assist* (1991), copycat (2516), me-first* (2504), sleep-talk (1766), instruct (3480) — call another move.
  - PARTLY 3fbb039: Sleep Talk done (call_own_move); Metronome, Assist, Copycat, Me First, Instruct left
  - FIXED 5647c2f (Metronome / Copycat / Assist via call_own_move from Any / Last Used / Party; Instruct via instruct_target; Me First is a Past move, not done)
- [low] ally-switch (2900), sky-drop* (2912), bide* (1356), uproar (1845), pursuit* (1809), powder* (3343), revival-blessing (4190) — PS: allyswitch swaps positions; skydrop two-turn carry; bide stores 2× damage; uproar 3-turn lock + no sleep; pursuit 2× on switching target; powder explodes Fire move users; revivalblessing revives a fainted party member at half HP.
  - FIXED b6d695d / 417346c / 1c73f4b: Ally Switch (move passives swap_with_ally + stall_counter, the allyswitch counter volatile), Uproar (on_try_hit wake-up, Uproar volatile with status passives locks_move + block_status_field), Revival Blessing (move passive revive_party_member, the trainer picks via rollFor)
  - WONTFIX: Sky Drop, Bide, Pursuit and Powder are `isNonstandard: "Past"` in PS data/moves.ts (not in Gen 9 play)
- [med] stomping-tantrum (3504), temper-flare (4448), assurance (2425), belch (3220), natural-gift* (2382), fling (2449) — basePowerCallback/onTry: stompingtantrum "if (pokemon.moveLastTurnResult === false) {" (BP ×2); assurance "if (target.hurtThisTurn) {" … "return move.basePower * 2;"; belch needs a Berry eaten; fling power from item.
  - PARTLY 38cc929: Stomping Tantrum, Temper Flare, Assurance (hit by a move this turn), Belch (fails; the move is still selectable) done; Fling and Natural Gift (Past) left
  - FIXED 940377c (Fling via psItems.json fling data + fling_item; Natural Gift is a Past move, left for Wave 6 Past list; Belch stays selectable but fails)
- [low] hyper-drill (4330), mighty-cleave (4404) — no `protect` flag in PS (go through Protect); see Part 3 protect.
  - FIXED 87557c8
- [low] max-flutterby*, max-strike*, max-phantasm*, max-ooze*, max-airstream*, max-wyrmwind*, max-quake*, max-darkness*, max-steelspike* (3746-3842) — Dynamax moves (Past): self.onHit "this.boost({ spa: -1 }, pokemon);" on each foe, etc. Out of Gen 9 play; listed for completeness.
  - WONTFIX (Wave 7): Dynamax / Max moves are out of scope (Kendon's gimmick decision, FIX_PLAN 'Not in scope': no Pokémon's whole gimmick is Dynamax)

---

## Part 4: standard PS moves that need more than base damage + PokéAPI meta, with no MoveMechanics entry and no engine handling

Method (script over PS `Moves`, by inspection): a move "needs more" if its PS entry has any of damageCallback/damage, basePowerCallback/onBasePower, onModifyType, override*/ignore* stat flags, sideCondition, pseudoWeather/weather/terrain, slotCondition/isFutureMove, stallingMove/breaksProtect, callsMove, selfSwitch/forceSwitch, selfdestruct, ohko, multihit, crash/max-HP recoil, charge/recharge flags, `self` volatiles, selfBoost, a volatileStatus other than confusion/flinch, `tox`, secondaries with onHit or non-confusion/flinch volatiles, thawsTarget/sleepUsable/ignoreImmunity/ignoreAbility/smartTarget, or any other onX handler. Then drop ids that have a MoveMechanics entry, and grep `src/engine` + DMBattlePage for each id (only `destiny_bond` has a consumer, TurnMoveExecutor.ts:1128, but nothing sets it, so it stays). Excluded: Z/Max/G-Max, CAP/LGPE/Unobtainable/Future, Hidden Power type variants.
None of these ids are in DOCS/moves_backlog.json (that file lists the 232 existing MoveMechanics ids).

### missing move mechanics (count)
- [missing-entry] [high] **188 standard Gen 9 moves** (isNonstandard unset) lack their special behaviour; **53 more 'Past' moves** too (total 241). A few are partly covered by PokéAPI meta (e.g. Rest: sleep + 100% heal; Synthesis/Moonlight/Morning Sun/Shore Up: flat 50%; Strength Sap/Dream Eater: drain only), but the PS handler (weather scaling, conditions, immunities) is missing. Weather/terrain/room/screen moves can be set by hand by the DM in DMBattlePage; the move itself does nothing.
  - ours: absent from src/engine/data/MoveMechanics.ts; no engine code by id.
  - PS: data/moves.ts — e.g. foulplay "overrideOffensivePokemon: 'target',"; knockoff onBasePower "return this.chainModify(1.5);" (when the target holds a removable item); tailwind "sideCondition: 'tailwind',"; outrage self "volatileStatus: 'lockedmove',"; fakeout onTry "if (source.activeMoveActions > 1) {".
  - fix: add MoveMechanics entries per group below (start with the variable-power, lock-in, side/field, Fake Out, Sucker Punch, Knock Off, U-turn-style and crash groups).
  - FIXED 40d2c35 (Wave 6): every standard move is handled (`node scripts/list-unhandled-moves.mjs`: 3 left, Celebrate, Happy Hour, Splash, which have no battle effect; Future Sight / Doom Desire d9a37d2, Order Up c7939f2 last). The 53 Past moves stay out of scope (not in Gen 9 play; FIX_PLAN Wave 6).

Standard (188), grouped by first matching mechanic:
- **Side conditions (screens, Tailwind, hazards, guards, pledges)** (3): lightscreen, reflect, tailwind
- **Weather / terrain / rooms / Gravity (pseudoWeather, weather, terrain)** (11): electricterrain, grassyterrain, magicroom, mistyterrain, psychicterrain, raindance, sandstorm, snowscape, sunnyday, trickroom, wonderroom
- **Fixed / callback damage** (2): comeuppance, metalburst
- **Crash or max-HP recoil** (5): axekick, highjumpkick, steelbeam, struggle, supercellslam
  - FIXED a84470b / 5ace509 (hasCrashDamage + crash_damage action; Steel Beam on_after_move 50% + crash; Struggle 1/4 direct). Jump Kick (Past) is covered by hasCrashDamage too.
- **Type-changing moves** (8): aurawheel, ivycudgel, judgment, ragingbull, revelationdance, terastarstorm, terrainpulse, weatherball
  - PARTLY 778dec7: 7 of 8 (Tera Starstorm needs Terastallization: skipped). Left: Utility Umbrella vs Weather Ball (FIXED: see git log "Utility Umbrella"), Aura Wheel failing for non-Morpeko, -ate abilities still convert Weather Ball / Terrain Pulse when no weather / terrain is up (PS noModifyType), the type_selector UI doesn't offer 'user_first_type'.
- **Variable base power (basePowerCallback / onBasePower)** (46): acrobatics, avalanche, barbbarrage, beatup, brine, collisioncourse, crushgrip, dragonenergy, echoedvoice, electroball, electrodrift, eruption, expandingforce, facade, ficklebeam, firepledge, flail, furycutter, fusionbolt, fusionflare, grassknot, grasspledge, gravapple, gyroball, hardpress, heatcrash, heavyslam, hex, infernalparade, knockoff, lashout, lastrespects, lowkick, payback, powertrip, psyblade, ragefist, retaliate, reversal, risingvoltage, rollout, round, storedpower, venoshock, waterpledge, waterspout
  - PARTLY 3da6109: lashout, lastrespects, retaliate, and the weight modifiers (Heavy / Light Metal, Float Stone, Autotomize via getWeight). 37 of 46 done; left: beatup, echoedvoice, round, fusionbolt/fusionflare, the pledges, rollout.
  - PARTLY f37b140 / 97ce895 / 81bdd03: 34 of 46 done (knockoff earlier). Left: beatup, echoedvoice, round, fusionbolt/fusionflare, the 3 pledges (combos), rollout (lock-in group), lashout (needs a stats-lowered-this-turn flag at every stage-change site), lastrespects / retaliate (need side faint counters). Weight modifiers (Heavy/Light Metal, Float Stone, Autotomize) aren't applied to [weight]; Expanding Force's spread in Psychic Terrain isn't modelled.
- **Stat-calc overrides (Foul Play, Body Press-like, ignore boosts)** (3): darkestlariat, foulplay, sacredsword
  - FIXED e5f15c0 (use_target_offense, ignore_defense_stages; ignoreEvasion was already read from psMoves.json)
- **Badly poison** (3): malignantchain, poisonfang, toxic
  - FIXED 87557c8 (PS status 'tox' and secondary status 'tox')
- **Volatile status on target or self** (9): defensecurl, destinybond, disable, encore, followme, helpinghand, imprison, minimize, ragepowder
- **Self volatile (lock-in, Uproar, etc.)** (6): doubleshock, glaiverush, outrage, petaldance, ragingfury, thrash
- **Once-per-move self boost** (1): clangingscales
  - FIXED 87557c8 (PS selfBoost -> on_after_move)
- **Special secondaries (custom onHit, non-confusion volatiles)** (9): alluringvoice, burningjealousy, direclaw, eeriespell, saltcure, sparklingaria, syrupbomb, throatchop, triattack
- **Misc flags (thaws target, sleep-usable, ignores immunity/ability)** (11): futuresight, hydrosteam, matchagotcha, moongeistbeam, photongeyser, scald, scorchingsands, snipeshot, snore, steameruption, sunsteelstrike
- PARTLY (Oct 2026): the three groups below were re-inventoried by `node scripts/list-unhandled-moves.mjs` (71 still unhandled at the start of that pass); progress per mechanic is in FIX_PLAN.md "Wave 6 progress" (34 done: fail checks, stat stages, HP moves, special secondaries, rain storms).
- **Other onX handlers (item/ability/type/stat manipulation, healing variants, cures)** (71): afteryou, beakblast, bellydrum, bleakwindstorm, blizzard, brickbreak, bugbite, celebrate, clangoroussoul, clearsmog, conversion, conversion2, covet, darkvoid, doodle, doomdesire, dreameater, fakeout, falseswipe, fellstinger, filletaway, firstimpression, floralhealing, flyingpress, focuspunch, forestscurse, freezedry, growth, guardsplit, happyhour, haze, healbell, healpulse, icespinner, incinerate, junglehealing, lastresort, lockon, lunarblessing, magneticflux, mimic, moonlight, morningsun, orderup, painsplit, pluck, pollenpuff, poltergeist, powersplit, present, psychicfangs, psychup, quash, recycle, relicsong, rest, sandsearstorm, shellsidearm, shoreup, sketch, splash, steelroller, strengthsap, suckerpunch, synthesis, takeheart, thief, thunderclap, topsyturvy, upperhand, wildboltstorm

Past (53): aromatherapy, autotomize, bestow, boltbeak, camouflage, captivate, chipaway, dragonrage, electrify, fishiousrend, flameburst, flowershield, foresight, frustration, gearup, hail, hiddenpower, iceball, iondeluge, jumpkick, laserfocus, luckychant, mindreader, miracleeye, mirrormove, mudsport, multiattack, naturepower, nightmare, odorsleuth, plasmafists, psychoshift, punishment, purify, rage, refresh, return, revenge, rototiller, secretpower, shelltrap, smellingsalts, snatch, sonicboom, spotlight, synchronoise, technoblast, trickortreat, trumpcard, venomdrench, wakeupslap, watersport, wringout

---

## Summary

Scope checked: 245/245 MoveMechanics entries (2 out of scope: sappy-seed LGPE, power-shift Unobtainable), 16 engine interpretation topics (Part 2), 18 move groups / PS flags (Part 3), and all 892 standard+Past PS moves scanned for Part 4 (685 standard, 207 Past; Z/Max/G-Max excluded).
Findings: 112 (high 24, med 53, low 35), counting each grouped stub line in Part 1 as one finding.

**High (fix first):**
1. Priority never loaded from PokéAPI ⇒ every official move is priority 0 (pokeApi.ts:78-91).
2. Self stat changes go to the target: Close Combat, Overheat, Draco Meteor, Rapid Spin, Flame Charge, Power-Up Punch… (PokeApiTranslator.ts:51, 68-80; ignores meta.category "damage-raise").
3. Recoil is a flat 25/33/50 HP, not % of damage (hpAmount has no 'Percent Damage Dealt' branch, RuleEvaluator.ts:302-307).
4. Flinch does nothing (no flinch status in StatusMechanics).
5. Crit chance is always 1/24: crit_rate, Focus Energy, Scope Lens, always-crit moves ignored.
6. No spread 0.75 modifier.
7. Contact = physical (76 non-contact physical + 7 special contact wrong) — drives Rough Skin, Static, Tough Claws, Rocky Helmet, protect punishments.
8. Protect blocks every move incl. status moves and no-protect-flag moves; King's Shield/Obstruct/Silk Trap block status moves.
9. No punch / bite / slicing groups ⇒ Iron Fist, Strong Jaw, Sharpness never trigger (Sharpness also checks the wrong flag name).
10. Toxic / Poison Fang / Malignant Chain give regular poison.
11. Trapping moves (Bind, Fire Spin, Whirlpool, Infestation…) and Leech Seed do nothing beyond damage (PokéAPI ailments dropped, entries empty).
12. Silk Trap doesn't protect and drops the user's Speed (translator rules shadow the MoveMechanics entry).
13. Defog adds Stealth Rock to the foe; Spikes/Toxic Spikes/Sticky Web land on the user's own side.
14. Tera Blast lowers the target's Atk/SpA every use.
15. Final Gambit deals 0 damage.
16. Rapid Spin removes nothing (and buffs the foe's Speed).
17. 188 standard Gen 9 moves (+53 Past) have no special handling at all (Part 4).

**Structural root causes worth fixing once:** (a) PokéAPI has no flags/priority handling ⇒ generate flag groups and priority from PS data; (b) translator rules replace MoveMechanics rules instead of merging (TurnMoveExecutor.ts:169-172); (c) translator ignores meta.category and unknown ailments; (d) on_attack_hit runs per hit, so "once per move" effects (Scale Shot, recoil, Life Orb) repeat.

Med/low: see sections (accuracy stage combination, never-miss moves can miss, OHKO formula, multi-hit distribution prompt, multi-accuracy, shared secondary roll keys, Sheer Force vs self drops, weather heals, drain/heal rounding, Big Root, Struggle recoil, sound/bullet/heal/wind/pulse/dance group gaps, Bulletproof name heuristic, Thunder/Hurricane weather accuracy, Smack Down grounding, Body Press, Roost, Endure, Protect stall counter, Counter/Mirror Coat, Memento/Healing Wish ifHit, Grudge/Magic Coat/Court Change/Tidy Up wrong actions, Meteor Beam/Skull Bash/Geomancy double boosts, Electro Shot, Scale Shot, Shed Tail sub HP, and the empty-stub groups).
