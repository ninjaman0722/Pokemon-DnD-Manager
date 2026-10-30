# Round 2 critique: opus-a

The engine facts below were checked in `src/engine/rules/RuleDictionary.ts`, plus `RuleEvaluator.ts` and `turn/moveDamage.ts` where a claim depended on them.

**Two engine facts every proposal, including mine, gets partly wrong:**
1. **Most events are closed to skills.** `HOLDER = ['ability','item','skill']`, so skills can use `on_turn_end`, `on_enter_field`, `on_damage_taken`, `on_foe_ko`, `on_ally_faint`, `on_switch_out` and `on_using_move`. They cannot use these:
   - `on_hp_drops_below`, `on_stat_drop` (ability, item);
   - `on_damage_calculation` (ability, item, status);
   - `on_hit_taken` (ability, status);
   - `on_eat_berry`, `on_flinch` (ability);
   - `on_bag_use`, `on_catch_attempt` (item);
   - `on_protect_hit` (status).

   Only gemini-a lists opening them. HP thresholds already work with `on_damage_taken` + `check_hp_percent` + `once`.
2. **`once` only works on event rules.** `claimOnce` runs only on the event path. `survive_fatal_hit` is a passive property that `moveDamage.ts` reads on every lethal hit, so a "once per battle" survive is really "every time". This hits my Breeder and Guardian, opus-b's `once:trainer` survives, and both Geminis' survives. Two fixes:
   - (a) an event applies a status that carries the survive, then cures it;
   - (b) make `once` work for passive properties.

   Either way, it must be a listed extension.

## 1. Per proposal

### gemini-a

**Steal:**
- **The `EVENT_OWNERS` audit.** It is the most accurate engine note of the four.
- **One `once_per: battle | switch | turn` rule field.**
- **The berry kit built from existing ids:** `berry_effect_multiplier`, `berry_pinch_threshold`, `eat_berry_later`. It needs no engine work and makes a ready-made Breeder specialty.
- **Respec at milestones:** re-pick sub-choices (type, biome, Herald) while the class stays locked.

**Broken:**
- **About 5,500 words, twice the cap**, and it reads as bonus lists: most tiers bolt 2–3 effects together.
- **Ace offers two cores joined by an "OR"**, so it has no single identity.
- **Medic's `draining_boost` is Big Root and touches only drain heals.** Recover gets nothing.
- **Guardian capstone: a permanent side-wide ×1.2 Def/SpD** (`side_stat_multiplier`), plus side-wide crit immunity from Phalanx. In co-op that covers the whole party; it's the strongest effect on the panel.
- **The `survive_fatal_hit` `require_full_hp: false` extension is unnecessary.** The action has only `target` and `consume`; Sturdy's full-HP gate is a condition. The real gap is `once`.
- **Coordinator is marked [E] ("exists today"), but no condition reads `user.move_streak`.**
- **Dead or overriding origin perks:** Pallet's Rare Candy does nothing under party-level sync, and the Kalos Mega perk sidesteps the DM-granted Key Stone.

### gemini-b

**Steal:**
- **Synergies count distinct species.**
- **Ranger: weather and terrain last 8 turns** (`extend_field_duration`). A cheap battle identity.
- **Class-granted moves are tagged `source:'class'`**, outside the learnset, and removed if the class changes.
- **The Boss question:** one Command per side, or one per trainer?

**Broken:**
- **The same length problem (about 5,400 words).** Breeder's core is four unrelated effects (egg moves, friendship ×2, NFE bulk, berries ×1.5). That isn't one build decision.
- **Ace contradicts itself:** the type is picked at the level-15 Specialty, but the level-1 core needs it.
- **Ace at 30 gets STAB ×2.0** (Adaptability for a mono team), breaking its own ×1.3 cap.
- **Aura Guardian at 50:** 20% HP for ×1.35, stacked on Pulse ×1.25, gives about ×1.69.
- **It uses `on_eat_berry`, `on_bag_use`, `on_protect_hit`, `on_stat_drop`, `on_hp_drops_below` and `on_catch_attempt` for skills**, without listing an extension to open them.
- **Area traits do battle maths** (Blackthorn ×1.1 against Dragons, Eterna turn-1 Grass, Cinnabar burn ×0.5). Origins then become mandatory optimisation.
- **Alola gives max friendship at the start**, which trivialises any friendship class. Kalos gives a Key Stone, which breaks the Mega rule.

### opus-b

**Steal:**
- **Breeder = Affection:** the real Gen 6–7 mechanic, at max friendship +1 crit stage and a rolled Endure. It's at parity-sized numbers and makes friendship the build stat.
- **Black Belt = Parental Bond on contact moves of 60 BP or less** (`multi_hit_parental_bond`, `check_move_bp`, `check_move_flag`). With the Magic-Missile split it changes move choice.
- **Scout = Sneak Attack:** ×1.25 against a target that hasn't moved yet (`check_will_move`).
- **Aura Guardian = Read Aura:** the DM reveals one foe's queued move. No engine work, and the most tabletop-feeling idea on the panel.
- **Hard limits:** one class multiplier per hit (at most ×1.33), +1 priority only, never touch type effectiveness.

**Broken:**
- **Skill rules on closed events:**
  - `on_hp_drops_below` (Ace Second Wind, Wild Child Frenzy);
  - `on_damage_calculation` (Black Belt Deflect, Scout);
  - `on_hit_taken` (Guardian Vengeance);
  - `on_catch_attempt` (Ranger, origins).

  Only `check_habitat` is listed as an extension.
- **`force_stab` (Pact Bearer) is labelled "Move: Always Gets STAB".** It's a move property; reading it from a holder-side skill is unproven.
- **Ace Purist: STAB ×2 at 5+**, against its own ×1.33 rule.
- **Ranger's core is entirely out of battle**, so in fights it plays as "no class" until level 10.
- **Two features are oversized.** Beast Master is a whole Battle Setup feature disguised as a specialty. Total Sight makes the DM read out every foe's move every round.

## 2. Where I changed my mind

- **Drop Ace 45** (×2 on not-very-effective hits). It is a type-effectiveness rewrite.
- **Scout: always-crit on the first turn → Sneak Attack ×1.25.** With pivots, mine meant a crit on every switch-in.
- **Breeder core: NFE ×1.5/×1.2 → Affection.** Mine was an Eviolite-plus for the whole team. NFE bulk and gemini-a's berry kit become its two specialties.
- **Black Belt core → Flurry (Parental Bond).** Empty Hand becomes a tier feature.
- **Roughneck: +2/+2 → +1/+1**, plus `block_forced_switch` while at 50% HP or below.
- **Calls → one Command per trainer per round, with uses written on each feature.** Drop `gain_call`, `calls_per_turn` and Aura's "+2 Calls": budgets plus refunds plus double turns is bookkeeping.
- **Guardian stays on the existing `redirect_moves`**, as a 1-turn status from a Command. No `intercept_hits`.
- **Add two extensions:** open events to skills, and `once` for passive properties.

## 3. Merged recommendation

**Structure:**
- **Class:** the only battle identity.
- **Origin and background:** out of battle only.
- **Synergies:** automatic, affecting only the matching Pokémon. Counting:
  - distinct species among the six brought, counted once at launch;
  - at most one type synergy and one pair synergy per Pokémon.
- **Command:** one per trainer per round, in the switch/item bracket. NPCs get classes too.

**Ceilings:**
- one class multiplier per hit, at most ×1.33 (Ace's STAB ×1.75 is the only exception);
- +1 priority at most, always gated;
- one survive per Pokémon per battle.

**Unlocks (party level, DM-editable):**

| Level | Unlock |
|---|---|
| 1 | Core |
| 15 | Tier I |
| 30 | Specialty, 1 of 2 |
| 45 | Tier II |
| 60 | Capstone |

The 15 and 30 unlocks sit just before evolution levels 16 and 36. Level 75 is a capstone few tables will reach.

**Classes:**
1. **Ace Trainer:** Signature Type: that type's Pokémon get STAB ×1.75. No stacking with Adaptability or Monotype.
2. **Roughneck:** Frenzy: the first drop to 50% HP or below gives +1 Atk and +1 SpA. Can't be forced out while at 50% or below.
3. **Black Belt:** Flurry: contact moves of 60 BP or less get a 25% Parental-Bond second hit, which can go to another target.
4. **Scout:** Sneak Attack: ×1.25 against a target that still has to move.
5. **Pokémon Ranger:** Hunt (Command): a marked foe takes ×1.2 and loses its evasion. Their weather and terrain last 8 turns; Favoured Habitat gives a catch bonus.
6. **Breeder:** Affection: at max friendship, +1 crit stage and a rolled 10% Endure. Friendship gains ×2.
7. **Medic:** Triage (Command): one bag healing item a round on any of your Pokémon, benched ones included. The item is spent.
8. **Guardian:** Bodyguard (Command): one Pokémon draws the foes' single-target moves for a turn, including those aimed at other players' Pokémon, and takes ×0.8.
9. **Coordinator:** Combo: each move that differs from the last adds ×1.1, up to ×1.3. Repeating a move resets it.
10. **Researcher:** Move Library: 6 known moves, 4 carried, picked after leads are revealed.
11. **Aura Guardian:** Read Aura (Command): the DM reveals one foe's queued move and target.
12. **Chosen:** Patron: a marked Herald gets the patron's Boon rule, and later the patron's ability once (`set_ability`).

## 4. For Kendon to decide

1. **Trainer action:** (A) one Command per round, which four classes are built on; or (B) only once-per-battle Orders, which makes those four flatter.
2. **Co-op Boss fights:** (A) one Command per trainer, with Bosses getting one per opposing player; or (B) one shared Command per side per turn.
3. **Unlock curve:** (A) 1/15/30/45/60; or (B) 1/15/30/50/75.
4. **Branching:** (A) one Specialty fork at 30; or (B) an A/B choice at every tier.
5. **What the Breeder rewards:** (A) max friendship; or (B) declining evolution.
6. **Ace STAB:** (A) ×1.75, never stacking; or (B) ×2.0 for a mono team.
7. **Off-learnset moves:** (A) one tagged class-move slot; or (B) none.
8. **Sub-choices:** (A) re-pickable at milestones; or (B) locked at creation.
