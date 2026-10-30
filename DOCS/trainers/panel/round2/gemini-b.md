# Design Panel — Round 2 Cross-Critique (`gemini-b`)

## 1. Critique of the Other Three Proposals

### Panellist `gemini-a`

#### Best Ideas Worth Stealing
1. **Explicit `EVENT_OWNERS` Audit (§7.1):** `gemini-a` was the only proposal to verify `EVENT_OWNERS` in `src/engine/rules/RuleDictionary.ts` (lines 241–271) and catch that `'skill'` is missing from `on_hp_drops_below`, `on_stat_drop`, `on_hit_taken`, `on_eat_berry`, `on_flinch`, `on_damage_calculation`, `on_catch_attempt`, and `on_bag_use`.
2. **Synergy Anti-Stacking Cap & Roster Diversity (§5):** Capping each Pokémon at **1 Type Synergy + 1 Species/Pair Synergy** and adding *Rainbow Lineup* (6 non-overlapping types) and *Little Cup Nursery* (`check_nfe`) rewards diverse rosters instead of forcing monotype teams.
3. **Full Six-Score Handling Mapping (§1):** Cleanly assigning non-battle roles to all six D&D scores (`STR` field obstacles, `DEX` catch throw, `CON` travel/rest stamina, `INT` lore/tech, `WIS` hidden spawns/foraging, `CHA` friendship/obedience) ensures no background stat is a dump stat when the campaign toggle is on.

#### What Is Broken, Overpowered, Un-fun, or Impossible as Claimed
- **Coordinator Core (*Contest Rhythm*) & Lv 75 (*Grand Finale*) fail in `RuleDictionary.ts`:**
  - Lv 1 claims `user.move_streak == 0` is expressible today (`[E]`). In `RuleDictionary.ts`, `user.move_streak` is a `VARIABLES` formula token (line 79), **not a condition**—no condition can compare `VARIABLES` without adding a new condition id. Worse, `user.move_streak` is *"times in a row, after the first"*, which is `0` on Turn 1 of every switch-in and on the first use of any move, not only after switching moves.
  - Lv 75 claims `check_moves_used` checks *"used 3 different moves since switching in"* (`[E]`). In `RuleDictionary.ts` (line 195), `check_moves_used` is hardcoded to **Last Resort** (*"Has Used Each of Its Other Moves Since It Came In, and Knows Another"*), which triggers on the 2nd move of a 2-move Pokémon and fails once all 4 moves have been used.
- **Black Belt Lv 75 cites `on_protect_hit` (`[E]`), which `'skill'` cannot own:** `EVENT_OWNERS.on_protect_hit` (line 256) is `['status']` only, and was omitted from `gemini-a`’s §7.1 owner expansion.
- **Aura Guardian Lv 75 misuses `change_form`:** Claims `change_form` grants *"+20 to Attack, Sp. Atk, and Speed base stats"*. In `RuleDictionary.ts` (line 439), `change_form.stats` takes fixed JSON overrides (`{"speed": 130}`), not additive deltas across arbitrary species.
- **Black Belt Lv 30 (*Iron Fist Dojo*) + *Technician* stacking:** Boosting moves with `check_move_bp <= 60` by `1.25×` stacks multiplicatively with *Technician* (`1.5×`), turning 60 BP priority moves into `112.5` effective BP before STAB.
- **Breeder Lv 1 is front-loaded stall:** Full *Ripen* (`berry_effect_multiplier: 2`) + *Gluttony* (`berry_pinch_threshold: 50`) at Level 1 turns Sitrus Berry into a 50% Max HP heal at half health across all 6 Pokémon (and **100% Max HP** with Lv 15 `eat_berry_later`).

---

### Panellist `opus-a`

#### Best Ideas Worth Stealing
1. **Origins Strictly Outside Battle Maths + 5-Item Template Menu (§1 & §3):** Keeping Region and Area traits 100% out of combat math (using a 5-template menu tied to Decision 24 encounter locations) eliminates competitive hometown min-maxing and makes DM homebrew effortless. `opus-a` also rightly caught that under Party Level Sync (Decision 20), Pallet Town’s Rare Candy and Blackthorn’s level-gap obedience do nothing and must be replaced.
2. **Roughneck (Barbarian) *Frenzy* Trade-off (§2):** Applying a *"Frenzied"* status below 50% HP that boosts offense while activating `disable_status_moves` (Assault Vest’s rule action) captures D&D Barbarian Rage (no status/setup moves while raging) and creates real tactical tension.
3. **Black Belt *Empty Hand* (`check_held_item: No Item`) & Cross-Player *Partner Pairs* (§2 & §5):** Building Monk around itemless Pokémon creates a genuine team-building trade-off, and allowing *Partner Pairs* to trigger across **any trainer on the player side** is fantastic for co-op tables.

#### What Is Broken, Overpowered, Un-fun, or Impossible as Claimed
- **Scout Core (*Ambush*) breaks Showdown parity with pivot moves:** `opus-a` grants `always_critical` on `check_turns_on_field == 0` unconditionally at Level 1 (not even gated by `check_will_move`), plus team-wide `bypass_hazard` and `can_bypass_trapping` at Lv 15, plus Sniper (`multiply_damage: 1.5` on `check_critical`) at Lv 60. Because *U-turn*, *Volt Switch*, and *Flip Turn* switch the user out, `turns_on_field` resets to `0` every time they re-enter. Two pivot Pokémon cycling back and forth get **guaranteed `2.25×` critical hits on every turn of the battle**, ignoring screens, Defense boosts, and their own *Draco Meteor*/*Overheat* stat drops, while immune to hazards.
- **Ace Trainer Lv 45 (*No Bad Matchups*) deletes the type chart:** Multiplying `Not Very Effective` moves of your Signature Type by `×2` (`check_type_effectiveness: Not Very Effective` → `multiply_damage: 2`) on top of `1.75×` STAB and free 5-turn weather (Lv 15 Call) means resisted STAB attacks hit for full neutral `1.75×` STAB (`2.625×` in Sun/Rain).
- **Guardian Core (*Sworn Shield*) is a permanent 0-cost *Follow Me*:** Applying a status with `redirect_moves` and `multiply_damage: 0.8` with **no `duration: 1`** makes one Pokémon permanently draw every single-target attack from Turn 1 for 0 Calls while still attacking freely every turn. Single-target bosses can never touch any other player’s Pokémon.
- **Breeder Core claims `check_held_item(not Eviolite)` exists:** In `RuleDictionary.ts` (line 166), `check_held_item.operator` has `['Any Item', 'No Item', 'Specific Item', 'Lost Its Item', 'A Berry', 'No Berry', 'Used Up a Berry', 'Removable Item']`—there is **no `'Not Specific Item'` operator**. Worse, granting `×1.5` Def/SpD and `×1.2` Atk/SpA to NFE Pokémon while leaving their item slot open for *Choice Band* or *Life Orb* makes NFE sweepers (*Scyther*, *Bisharp*, *Primeape*) out-stat fully evolved Pokémon at Level 1.
- **Roughneck Core (+2 Atk / +2 SpA at 50% HP on all 6 Pokémon):** Because `rule.once` is per-combatant (`ruleBasics.ts` line 14), every party Pokémon gets a free *Swords Dance* + *Nasty Plot* at Level 1 the first time it drops below 50% HP.

---

### Panellist `opus-b`

#### Best Ideas Worth Stealing
1. **Black Belt Core — *Flurry* (`multi_hit_parental_bond: 0.25` on contact moves $\le 60$ BP):** Gating `multi_hit_parental_bond` (`second_hit_multiplier: 0.25`) with `check_move_flag: contact` and `check_move_bp <= 60` is the cleanest mechanic across all four proposals—100% expressible today, balanced (`1.25×` total damage), breaks Focus Sash/Sturdy, and pairs with the app’s Magic-Missile hit splitting.
2. **`once: 'trainer'` vs Per-Pokémon `once: true` (§2 & §7.2):** `opus-b` is the only proposal to distinguish the existing per-combatant `Rule.once` flag (which fires up to 6 times per battle across a party) from a trainer-wide `once: 'trainer'` limit.
3. **Chosen Core — *Pact Bearer* (`force_stab` on Patron’s type):** Giving one marked party Pokémon STAB on its Patron’s type (`force_stab` + `check_move_type`) is immediately build-defining at Level 1 without bespoke per-legendary code.

#### What Is Broken, Overpowered, Un-fun, or Impossible as Claimed
- **Five classes cite event/action combinations that do not work in `RuleDictionary.ts`:**
  - **Ace Trainer Lv 10 (*Discipline*):** Uses `on_stat_drop` + `ignore_stat_drops`. Not only is `'skill'` absent from `EVENT_OWNERS.on_stat_drop` (`['ability', 'item']`, line 262), `ignore_stat_drops` (line 640) is a **passive property** checked *before* a drop is applied—triggering it inside `on_stat_drop` (which fires *after* a stat drop) does nothing.
  - **Ace Trainer Lv 35 & Wild Child Core:** Use `on_hp_drops_below`, whose `EVENT_OWNERS` is `['ability', 'item']` (line 260, no `'skill'`).
  - **Black Belt Lv 35 & Scout Core:** Put `multiply_damage` on `on_damage_calculation`. `'skill'` is missing from `EVENT_OWNERS.on_damage_calculation` (line 265), and `multiply_damage` (`propertyActions.ts` line 147) is a **`passive` property action**, not an `on_damage_calculation` action.
  - **Aura Guardian Lv 20 (*Aura Sphere*):** Claims `call_own_move` lets any Pokémon use *Aura Sphere*. In `RuleDictionary.ts` (line 730), `call_own_move` is a move-only mechanic that picks from `'Own' | 'Any' | 'Party' | 'Last Used'`—it cannot name a specific move ID.
- **Breeder (*Affection* & *Shake It Off*) causes constant dice-prompt spam:** Because the app never rolls dice (`BRIEF.md`: *"Chance events become 'roll for X (N%)' prompts that the table answers"*), a `20%` `check_chance` at `on_turn_end` while statused forces a table roll prompt **at the end of every turn**, plus a `10%`/`25%` roll on every KO hit. That is casino RNG you cannot plan around and slows table play to a crawl.
- **Unlimited per-round Commands on Medic, Guardian, and Aura Guardian:** Allowing Medic to use a Bag heal (+50% at Lv 10) as a free Command **every single round** with no per-battle cap, or Guardian to redirect hits at `×0.75` **every round**, turns mid-game battles (where Hyper Potions are cheap) into unbreakable stall loops.
- **Pokémon Ranger has zero battle mechanic at Level 1:** Ranger’s Core (*Favoured Habitat*) is catch-only; in a Level 1–9 trainer battle, the Ranger has no class.

---

## 2. Where I Changed My Mind (Dropping/Changing from `gemini-b`)

1. **Drop All Battle Rules from Origins (§3):** I gave Regions and Areas minor combat passives (e.g., Sinnoh `0.5×` Stealth Rock, Lavender Town `0.5×` Scrappy). `opus-a` and `opus-b` convinced me that **Origins should never touch battle math**—only catching (`on_catch_attempt`), friendship, rests, field skills, and lore. I also drop Pallet Town’s *Rare Candy* and Blackthorn’s *level-gap obedience* for `opus-a`’s level-sync-safe traits.
2. **Add `EVENT_OWNERS` Expansion + `once: 'trainer'` (§7):** I assumed `Rule.once` was a new extension and that `on_hp_drops_below`, `on_eat_berry`, `on_stat_drop`, `on_catch_attempt`, and `on_bag_use` already accepted `'skill'`. I now adopt `gemini-a`’s `EVENT_OWNERS` expansion and `opus-b`’s `once: 'trainer'` (since `Rule.once` already exists per-combatant in `ruleBasics.ts` line 14).
3. **Replace Black Belt’s Active Priority Core with `opus-b`’s *Flurry* + `opus-a`’s *Empty Hand*:** My Lv 1 Black Belt had a two-part passive/command split. `opus-b`’s *Flurry* (`multi_hit_parental_bond: 0.25` on `contact` moves $\le 60$ BP) is far more build-defining at Level 1, with `opus-a`’s itemless `check_held_item: No Item` as a Lv 15/30 Specialty branch.
4. **Add `opus-a`’s *Frenzied* Status Trade-off to Wild Child:** Instead of unconditional `1.3×` damage below 50% HP, Wild Child’s *Bloodied Frenzy* should apply a volatile status that boosts attack power (`1.3×` or `+1 Atk/SpA`) and `block_forced_switch`, while disabling Status moves (`disable_status_moves`) so it plays like a true Barbarian Rage.
5. **Drop Cross-Learnset Move Injection onto Permanent Sheets:** Instead of writing illegal moves into `pokemon.moves[]` for *Aura Guardian*, *Researcher*, and *Chosen*, *Chosen* uses `opus-b`’s `force_stab` on the Patron’s type at Lv 1, and *Researcher*’s 6-move Library stays strictly within the species’ legal learnset (plus Egg/Tutor moves via Specialty).

---

## 3. Merged Recommendation

### Overall Structure & Unlock Milestones
- **One Carrier (`TrainerSkill`, `RuleOwner = 'skill'`):** Origins (no battle rules), Backgrounds (+2/+1 or +1/+1/+1, 2 skills, 1 Origin Feat), Classes, Specialties, and Synergies all use standard `Rule[]`.
- **Unified Trainer Command Budget:** Each trainer has **1 Trainer Command per turn**, and each Command feature is limited by **`once: 'trainer'`** (1 use per battle across the trainer’s side, or 2 uses at high tiers), displayed as simple pips on the battle panel.
- **5-Tier Party-Level Schedule:** **Level 1** (Origin, Background + Origin Feat, Class Core) → **Level 15** (Tier 1 + Specialty fork, 1 of 2) → **Level 30** (Tier 2, final starter evolution) → **Level 50** (Tier 3, VGC/League standard) → **Level 65** (Tier 4 Capstone—reachable in real campaigns before level 75+).
- **Synergy Scope:** Evaluated once at battle launch across distinct species in the party (up to 6); affects **only the participating Pokémon** (`check_type` / `check_species` on `self`), capped at **1 Type Synergy + 1 Species/Pair Synergy** per Pokémon.

### The 12 Classes (One Line Each: `Name: Core Mechanic`)
1. **Ace Trainer *(Fighter)* — *Signature Type Mastery*:** Pick one elemental type; your Pokémon of that type upgrade their STAB on moves of that type from `1.5×` to `1.75×` (`modify_stab_multiplier: 1.75`, non-stacking with Adaptability), while off-type teammates gain `1.15×` BP when using coverage moves of that type.
2. **Wild Child *(Barbarian)* — *Bloodied Frenzy*:** While at or below 50% HP (`check_hp_percent <= 50`), your Pokémon deal `1.3×` direct attack damage (`multiply_damage: 1.3`, `step: 'Attack'`), cannot be forced out (`block_forced_switch`) or flinched, and cannot use Status moves (`disable_status_moves`).
3. **Black Belt *(Monk)* — *Flurry of Blows*:** Your Pokémon’s `contact` moves with Base Power $\le 60$ (`check_move_flag: contact` + `check_move_bp <= 60`) strike a second time at `25%` power (`multi_hit_parental_bond: 0.25`), with the second hit able to split targets under the Magic-Missile rule.
4. **Scout *(Rogue)* — *First-Strike Ambush*:** On a Pokémon’s first turn on the field (`check_turns_on_field == 0`), its attacks against a target that still has to act this turn (`check_will_move: target, Equal To`) deal `1.25×` damage (`multiply_damage: 1.25`) and gain `+1` critical-hit stage (`boost_critical_stage: 1`).
5. **Pokémon Ranger *(Ranger)* — *Capture Styler & Fieldcraft*:** Gain `+25` `catch_rate_modifier` (`~+3` on the catch d20) in your Favoured Biome, and in battle, Weather and Terrain set by your Pokémon last **8 turns** (`extend_field_duration: 8`) and grant your active Pokémon `1.15×` Speed (`multiply_stat`).
6. **Breeder *(Druid)* — *Raised Right*:** Your Pokémon can learn any species Egg Move on Rest, your Not-Fully-Evolved Pokémon (`check_nfe`) gain `1.2×` Defense and Sp. Def (`multiply_stat: 1.2`), and all your Pokémon boost Berry effects by `1.5×` (`berry_effect_multiplier: 1.5`).
7. **Medic *(Cleric)* — *Combat Triage*:** Your Pokémon’s healing moves (`check_move_flag: heal`) gain `+1` priority (`modify_priority: 1`) and restore `1.25×` HP (`draining_boost: 1.25`), and once per battle (`once: 'trainer'` Command) you may use a Bag healing/status item without spending your Pokémon’s move.
8. **Guardian *(Paladin)* — *Bodyguard’s Oath*:** Once per battle (`once: 'trainer'` Command, 2/battle at Lv 30), your active Pokémon intercepts single-target foe moves aimed at any ally on your side this turn (`redirect_moves`) at `0.75×` damage (`multiply_damage: 0.75`), and gains `+1` Attack/Defense when an ally faints (`on_ally_faint`).
9. **Coordinator *(Bard)* — *Showtime Combo*:** Each consecutive turn your Pokémon uses a move different from its previous move (`[user.variety_streak]`, capped at 3), its moves gain `+10%` damage per step (`multiply_damage: 1 + 0.1 * [user.variety_streak]`) and `1.5×` secondary effect chance (`secondary_chance_multiplier: 1.5`).
10. **Researcher *(Wizard)* — *Move Library & Field Scan*:** Each of your Pokémon maintains **6 known moves** and locks in 4 at Battle Setup after leads are shown, and your lead Pokémon reveals foes’ held items (`frisk_opponents`) and strongest move (`forewarn_reveal`) on entry (`once: 'trainer'`).
11. **Aura Guardian *(Sorcerer)* — *Read Aura & Pulse Conduit*:** Moves with the `pulse` flag (`check_move_flag: pulse`) gain `1.25×` Base Power (`multiply_base_power: 1.25`), and once per battle (`once: 'trainer'` Command, 2/battle at Lv 30) you reveal a foe’s queued move and target before locking in your turn and grant `lock_on`.
12. **Chosen *(Warlock)* — *Pact of the Herald*:** Designate one party Pokémon on Rest as your **Pact Herald**; while active, it gains full `1.5×` STAB on your Legendary Patron’s primary type (`force_stab` + `check_move_type`) plus the Patron’s 1-rule Minor Boon.

---

## 4. Unresolved Disagreements for Kendon to Decide

1. **Active Trainer Actions — Shared Call Pool vs. Per-Feature `once: 'trainer'` Pips:**
   - **Option A (`opus-a` Shared Pool):** Every trainer gets a shared pool of **2 Calls per battle** (3 at Lv 30) to spend across any Command features they have.
   - **Option B (`gemini-a` / `gemini-b` / `opus-b` Per-Feature Pips):** No separate Call resource; individual active features simply carry `once: 'trainer'` (1 pip per battle for that specific feature, max 1 Command used per turn).
2. **Capstone Party Level — Level 60 vs. Level 75:**
   - **Option A (`opus-a` Compact Curve: `1 / 15 / 30 / 45 / 60`):** Capstones unlock at Party Level 60 so standard campaigns (which often end around the Elite Four at Lv 55–65) actually play with their capstone.
   - **Option B (`gemini-a` / `gemini-b` / `opus-b` Full Curve: `1 / 15 / 30 / 50 / 75`):** Capstones unlock at Party Level 75, reserving peak powers for post-League / Legendary arcs.
3. **Breeder’s Build-Around Identity — Berries + NFE Support vs. Full-Team Eviolite vs. Affection RNG:**
   - **Option A (`gemini-a` / `gemini-b` Deterministic Caretaker):** Egg moves + `1.5×` Berry mastery + modest `1.2×` Def/SpD for NFE Pokémon (zero dice prompts, doesn’t break held items).
   - **Option B (`opus-a` NFE Hyper-Carry OR `opus-b` Affection Rolls):** Either `opus-a`’s massive `1.5×` Def/SpD + `1.2×` Atk/SpA for declining evolution, or `opus-b`’s Gen 6–7 Affection `10%–25%` table-roll survival/status cures.
4. **Partner Pair Synergy Scope in Multi-Player Battles:**
   - **Option A (Trainer’s Own Party Only):** Both halves of a Partner Pair (e.g., *Plusle + Minun*) must belong to the **same trainer’s 6-Pokémon party** at battle launch.
   - **Option B (`opus-a` Co-op Field Synergy):** Partner Pairs trigger whenever both species are **on the allied field together**, even if controlled by two different players.
