# Design Panel Round 2: Cross-Critique (`gemini-a`)

## 1. Critique of the Other Three Proposals

### Panellist `gemini-b`

**Best ideas worth stealing:**
1. **`user.variety_streak` in `VARIABLES`:** Counting consecutive non-repeating moves (`0–5`, the inverse of existing `user.move_streak` in [`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts#L79)) lets Coordinator scale damage and accuracy inside a single `multiply_damage` formula (`1 + 0.1 * [user.variety_streak]`) without stacking volatile status layers.
2. **Distinct-species synergy counting at battle launch:** Requiring **distinct species** in `check_party_type_count` / `check_party_species_set` prevents 3-Pikachu cheese, and locking the count at battle launch prevents mid-turn KOs from altering damage math mid-resolution.
3. **Aura Guardian's *Adaptive Aura* (`category_by_stat: Stats`):** Letting `pulse` and Fighting/Psychic moves use whichever offensive stat (`Attack` or `Sp. Atk`) is higher (Photon Geyser style) turns physical/mixed Fighting types into true Pulse users.

**What is broken, overpowered, un-fun, or impossible as claimed:**
- **Unclaimed `EVENT_OWNERS` gaps:** `gemini-b` §7 claims only 8 small extensions are needed and omits `EVENT_OWNERS`, yet repeatedly puts trainer `'skill'` rules on events whose `EVENT_OWNERS` in [`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts#L241-L271) **exclude `'skill'`**:
  - `on_protect_hit` (`['status']` only): Black Belt Lv 30 (*Deflect & Counter*) cannot fire from a trainer skill.
  - `on_eat_berry` (`['ability']` only, hardcoded to `getAbilityTriggers(c)` in [`TurnShared.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/turn/TurnShared.ts#L262)): Breeder Lv 15 and Johto Region will never fire.
  - `on_hp_drops_below` (`['ability', 'item']`), `on_stat_drop` (`['ability', 'item']`), `on_catch_attempt` (`['item']`), and `on_bag_use` (`['item']`) also ignore `'skill'` today.
- **Move-owned and side-condition-only actions placed on `skill` rules:**
  - `pivot_move` (Scout Lv 30), `category_by_stat` (Aura Guardian Lv 15), and `leave_one_hp` (Ranger Lv 75) are **move-mechanics actions** ([`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts#L694-L732)) read from a move's own rules by the move executor, not from `skill` passives or `on_after_move`.
  - `protect_side` and `broken_by_feint` (Guardian Lv 75) only work as `passive` properties on a `side_condition` ([`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts#L752-L754)), not as direct actions on `on_trainer_action`.
  - `apply_aura` (Aura Guardian Lv 75) only accepts a single `move_type` ([`propertyActions.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/propertyActions.ts#L280)); it cannot express "1.15× on STAB and `pulse` moves."
  - `extend_field_duration` (Ranger Lv 1, Guardian Lv 15) is read via `getPassiveActionParameters` in [`field.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/actions/field.ts#L55), which currently checks only `ability` and `item` triggers, not `perkRules` ([`CombatantProperties.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/CombatantProperties.ts#L92)).
- **Origin combat bloat & spreadsheet micro-bonuses:** Putting battle rules into nearly every Origin (e.g., Pallet Town `1.05×` BP, Eterna `1.1×` BP, Sinnoh `0.5×` Stealth Rock) forces players to min-max their hometown for combat. A `1.05×` Base Power modifier is invisible at the table.
- **Overpowered:** Breeder Lv 75 grants `+1` to **all 5 stats** on `on_enter_field` for any max-friendship Pokémon (a free omniboost on switch-in). Wild Child Lv 15 boosts `recoil` moves by `1.2×` *and* grants `recoil_immunity` below 50% HP, erasing all risk from Brave Bird / Flare Blitz / Head Smash.

---

### Panellist `opus-a`

**Best ideas worth stealing:**
1. **Origins have zero battle math + 5 modular Area templates:** Keeping Origins strictly out of combat, linking Areas to encounter `locations` (Decision 24), and building Area traits from 5 clean templates (*Native Catch*, *Kin*, *Field Knack*, *Starting Kit*, *Lore*) makes DM homebrew effortless. Also, spotting that *Pallet Town's Rare Candy* and *Blackthorn's level-gap obedience* are dead mechanics under Decision 20's Party Level Sync is a sharp catch.
2. **Real build trade-offs (Black Belt *Empty Hand* & Roughneck *Frenzy*):** Requiring `check_held_item(No Item)` for Black Belt and applying `disable_status_moves` (Assault Vest lock) during Roughneck's Frenzy force real team-building sacrifices instead of handing out unconditional buffs.
3. **Co-op *Partner Pair* Synergy:** Allowing 2-Pokémon pairs (Plusle + Minun, Latias + Latios) to trigger across allied trainers on the field is fantastic for table camaraderie.

**What is broken, overpowered, un-fun, or impossible as claimed:**
- **Engine claims that fail in [`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts) / [`RuleEvaluator.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleEvaluator.ts):**
  - **`passive` + `once` does not work, and `survive_fatal_hit` is Sturdy:** `opus-a` uses `passive` + `once` + `survive_fatal_hit` for Breeder Lv 15 and Guardian Lv 60. First, `providedParams` ([`CombatantProperties.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/CombatantProperties.ts#L314)) never calls `claimOnce`, so `rule.once` is ignored on `passive` rules. Second, `survive_fatal_hit` ([`propertyActions.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/propertyActions.ts#L76)) is **Sturdy / Focus Sash**—it only prevents OHKOs from **100% full HP**, not "survive one KO at 1 HP" from any HP.
  - **`claimOnce` bug on `on_damage_taken (once)`:** Roughneck's Core uses `E on_damage_taken (once) · C check_hp_percent <= 50`. In [`RuleEvaluator.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleEvaluator.ts#L479), `claimOnce(rule, combatant)` runs **before** `evaluateRuleBlock` checks `rule.conditions`! If a Pokémon takes a hit at 85% HP on Turn 1, `claimOnce` burns its once-per-battle flag and Frenzy never activates when it later drops below 50%.
  - **Ace Trainer Lv 45 (*No Bad Matchups*):** Claims `check_type_effectiveness(Not Very Effective) · multiply_damage ×2` makes NVE hits neutral. In `RuleDictionary.ts`, `Not Very Effective` matches both `0.5×` and `0.25×` (double resist becomes `0.5×`, not neutral), and giving an entire team unconditional Tinted Lens on top of `1.75×` STAB deletes type resistances from the game.
  - **Coordinator Core:** Claims a single `on_using_move` rule does `apply_status("Combo", max_layers 5) or cure_status`. Rules have no `else` branch; this requires two rules, plus 5 separate `passive` rules checking `check_status_value`.
- **Severely Overpowered (Breaks 1:1 Showdown Parity):**
  - **Scout Core (Lv 1) — Guaranteed Crits on Every Switch-In (`always_critical` on `turns_on_field == 0`):** Every switch-in, Fake Out, U-turn, Volt Switch, and Flip Turn is an automatic `1.5×` critical hit (ignoring screens, Intimidate, and Defense boosts) from Level 1! Combined with Lv 15 permanent `can_bypass_trapping` + `bypass_hazard` (free Heavy-Duty Boots + Shed Shell on all 6 Pokémon while holding Choice Band) and Lv 60 Sniper (`2.25×` on every switch-in), Scout breaks the battle engine in half.
  - **Breeder Core (Lv 1) — `1.5×` Def/SpD and `1.2×` Atk/SpA on all NFE Pokémon:** Turning Scyther, Porygon2, Bisharp, Duraludon, and Gligar into 650+ BST juggernauts at Level 1 while still holding Leftovers or Choice Band is absurdly overtuned.
  - **Aura Guardian — 4–5 Calls per battle + 2 Calls per turn:** Handing out `+1 Priority` (*Quicken*) or `0.5×` damage (*Ward*) 4–5 times per battle turns every turn into trainer spell-spam.
  - **Dead UI Resource for 5 Classes:** Giving every trainer "2 Calls at Lv 1, 3 at Lv 30" when 5 classes (Roughneck, Black Belt, Scout, Breeder, Coordinator) have **zero Calls** leaves those players staring at useless pips on their HUD.

---

### Panellist `opus-b`

**Best ideas worth stealing:**
1. **`once: 'trainer'` (trainer-scoped once-per-battle):** Existing `rule.once` is tracked per combatant (`owner.once_rules_fired` in [`RuleEvaluator.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleEvaluator.ts#L413)), meaning a `once: true` trainer skill actually fires **6 times per battle (once per party Pokémon)**! `opus-b` was the only proposal to explicitly distinguish per-Pokémon `once` from `once: 'trainer'`.
2. **Black Belt's *Flurry* (`multi_hit_parental_bond` on $\le 60\text{ BP}$ contact moves):** Giving low-BP contact moves a 25% second strike that works with Kendon's Magic-Missile hit splitting and Technician/punch moves is immediately build-defining and fun.
3. **Tabletop-native *Read Aura* button:** Implementing Aura Guardian's move reveal as a UI "Reveal" button on the foe's queued action card avoids over-engineering the rule engine.

**What is broken, overpowered, un-fun, or impossible as claimed:**
- **Broken engine claims in [`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts):**
  - **`on_damage_calculation` + `multiply_damage` is a complete no-op:** Scout Core (`on_damage_calculation + multiply_damage + check_will_move`) and Black Belt Lv 35 (`on_damage_calculation + multiply_damage, owner Target, once`) do nothing. `multiply_damage` is a **passive property** ([`propertyActions.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/propertyActions.ts#L146)) read only from `passive` rules; it has **no handler** in `ACTION_HANDLERS` ([`RuleEvaluator.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleEvaluator.ts#L58)) when triggered by `on_damage_calculation`.
  - **Missing `EVENT_OWNERS`:** Like `gemini-b`, `opus-b` uses `on_stat_drop`, `on_hp_drops_below`, `on_hit_taken`, and `on_catch_attempt` on trainer skills without adding `'skill'` to `EVENT_OWNERS`.
  - **Move-only actions on skills:** Chosen Core uses `force_stab` ([`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts#L715), a move-owned action) and Aura Guardian Lv 20 uses `call_own_move` (line 730, a move-owned action that picks a random/table move from `'Own' | 'Any' | 'Party' | 'Last Used'` and cannot specify *Aura Sphere*).
  - **`survive_fatal_hit` on Wild Child Lv 35/75:** Fails because `survive_fatal_hit` requires full HP (Sturdy), whereas Wild Child's Frenzy requires being below 50% HP.
- **Un-fun at the table / Pacing killers:**
  - **Breeder adds constant table-roll popup spam:** Because the app never rolls dice (`BRIEF.md`), Breeder's `10%/25%` `check_chance` Endure roll on every fatal hit and `20%` `check_chance` status-cure roll at `on_turn_end` force the table to stop and roll dice at the end of every single turn a Pokémon has a status condition.
  - **Medic Core (Lv 1) — Free Bag Heal Every Round:** Allowing a Medic to use a Potion/Full Restore **every single round** as a free Command without spending a Pokémon's turn creates miserable stall battles. Money is not a combat balancing brake.
  - **Scout Core (Lv 1) — Always-on `1.25×` damage whenever moving first:** Unlike a Turn-1 Ambush (`turns_on_field == 0`), giving `1.25×` damage on **every turn** a Pokémon is faster turns Speed into an unconditional Life Orb with no recoil.

---

## 2. Where I Changed My Mind (`gemini-a`)

1. **Strip all battle rules out of Origins (adopt `opus-a` / `opus-b`):** My Round 1 proposal put combat effects on Sinnoh, Kalos, Johto, and Lavender Town. That was wrong—Origins should be **100% out-of-battle** (catching, friendship, exploration, rest/crafting) so players pick their hometown for roleplay, not battle math. I also adopt `opus-a`'s fix for Pallet Town and Blackthorn City (replacing Rare Candy and level-obedience, which do nothing under Party Level Sync).
2. **Distinguish `once: 'trainer'` vs. `once: 'combatant'` and fix `claimOnce` ordering (adopt `opus-b`):** I proposed `once_per: 'battle' | 'switch' | 'turn'`, missing that existing `rule.once` is tracked per combatant (`owner.once_rules_fired`) AND runs before `evaluateAllConditions` in `RuleEvaluator.ts`. We need `once: 'trainer'` (1/battle for the whole trainer), `once: 'combatant'` (1/battle per Pokémon), and `once: 'switch'`, evaluated **after** conditions pass.
3. **Upgrade Breeder's Core from Berry-only to Egg Moves + NFE + Berries (adopt `opus-a`'s NFE hook at sane numbers):** My Lv 1 Breeder relied too heavily on consumable Berries. Combining Egg Moves + a balanced NFE defense boost (`1.25×` Def/Sp. Def when `check_nfe` and not holding Eviolite, honouring Decision 20's "decline evolution") + Berry Ripen makes Breeder build-defining from Turn 1 without `opus-a`'s broken `1.5×` Def/SpD + `1.2×` Atk/SpA stats or `opus-b`'s roll spam.
4. **Use `user.variety_streak` (`gemini-b` / `opus-b`) for Coordinator:** Replaces my binary `user.move_streak == 0` check with a clean 1-to-3 step combo counter (`+10%` damage per step).
5. **Move Capstone to Party Level 60 (`1 / 15 / 30 / 45 / 60` from `opus-a`):** Standard campaigns finish around Champion level (55–65). Putting the Capstone at Level 60 instead of 75 guarantees players actually get to enjoy their Capstone for a full arc.

---

## 3. Merged Recommendation

### Structure & Unlock Schedule
- **Single Rule Carrier:** Every Origin, Background Feat, Class node, Specialty, and Synergy is a data-driven `TrainerSkill` / house-rule entry (`RuleOwner = 'skill'`) compiled by `buildCombatants` into side-scoped trainer auras.
- **Origins (Region + Area):** Picked at creation; **zero battle math** (only `on_catch_attempt`, friendship, rests, field skills, lore). Areas link to encounter `locations` using `opus-a`'s 5 templates.
- **Backgrounds:** Picked at creation; grant **+2/+1 (or +1/+1/+1)** ability scores, **2 proficiencies**, and **1 Origin Feat** (*Lookout*, *Move Tutor's Pupil*, *Field Researcher*, *Hard Hitter*, *Whisperer*, or *Skilled*).
- **Trainer Commands:** At most **1 Trainer Command per trainer per round** (switch/item bracket, uses no Pokémon's move). Active features use per-feature **`once: 'trainer'`** pips—no shared "Calls" pool that leaves passive classes with dead UI pips.
- **Party Synergies:** Counted **once at battle launch** across **distinct species** in the trainer's 6-Pokémon party (`check_party_count`), affecting **only matching Pokémon** on the field (max 1 Type Synergy + 1 Species/Pair Synergy per Pokémon; *Partner Pairs* work across co-op teammates).
- **Unlock Levels (Party Level):** **Lv 1** (Origin, Background, Class Core) → **Lv 15** (Tier 1 Feature) → **Lv 30** (Specialty Choice: 1 of 2–3 branches) → **Lv 45** (Tier 2 Feature) → **Lv 60** (Class Capstone).

### The 12 Classes (Name: Core Mechanic)
1. **Ace Trainer (Fighter):** *Signature Type Mastery* — Pick a type; your Pokémon of that type upgrade STAB to `1.75×` (non-stacking with Adaptability), while off-type teammates gain `1.15×` Base Power on coverage moves of that type.
2. **Wild Child (Barbarian):** *Bloodied Frenzy* — When a Pokémon drops to $\le 50\%$ HP (`once: 'combatant'`), it gains `+1 Attack` and `+1 Sp. Atk`, and while $\le 50\%$ HP it cannot be forced out (`block_forced_switch`) or flinched (Lv 30 *Berserker* Specialty upgrades to `+2 Atk/SpA` but locks out status moves via `disable_status_moves`).
3. **Black Belt (Monk):** *Empty-Hand Flurry* — Your Pokémon's contact moves with BP $\le 60$ (or any contact move while holding `No Item`) strike a second time at `25%` power (`multi_hit_parental_bond: 0.25`, splittable via Magic-Missile), plus a `once: 'trainer'` `+1 Priority` Focus Command.
4. **Scout (Rogue):** *First-Strike Ambush* — On a Pokémon's first turn on the field (`turns_on_field == 0`), attacks against a target that still has to act (`check_will_move`) deal `1.25×` damage and gain `+1` crit stage.
5. **Pokémon Ranger (Ranger):** *Capture Styler & Hunter's Quarry* — Gain `+3` Catch bonus (`catch_rate_modifier: 30`) in Favoured Biomes, weather/terrain your Pokémon set lasts `8 turns`, and `once: 'trainer'` mark a foe as *Quarry* (`1.2×` damage from your side, ignores Evasion).
6. **Breeder (Druid):** *Raised Right* — Your Pokémon can learn any legal Egg Move, NFE Pokémon (`check_nfe`, not holding Eviolite) gain `1.25×` Defense and Sp. Def, and held Berries have `1.5×` effect (`berry_effect_multiplier`) and trigger at `50%` HP.
7. **Medic (Cleric):** *Combat Triage* — Your Pokémon's healing moves (`check_move_flag: heal`) gain `+1 Priority` and `1.25×` healing, and `once: 'trainer'` per battle (2/battle at Lv 45) you may use a Bag healing/status item as a free Trainer Command without spending a Pokémon's turn.
8. **Guardian (Paladin):** *Bodyguard's Oath* — `once: 'trainer'` per battle (2/battle at Lv 30), declare a **Bodyguard** Command on your active Pokémon: it redirects single-target foe moves aimed at any ally (including other players' Pokémon) to itself at `0.75×` damage.
9. **Coordinator (Bard):** *Contest Combo* — Each consecutive turn your Pokémon uses a different move (`user.variety_streak`, max 3), its moves gain `+10%` damage and `+5%` accuracy per step, plus a `once: 'trainer'` Command to give a Status or `sound`/`dance` move `+1 Priority`.
10. **Researcher (Wizard):** *Move Library & Field Scan* — Each Pokémon keeps a **6-move prepared pool** (picking 4 at battle launch, with a `once: 'trainer'` mid-battle swap Command at Lv 30), and on entry your lead reveals foes' held items (`frisk_opponents`) and strongest move (`forewarn_reveal`).
11. **Aura Guardian (Sorcerer):** *Read Aura & Pulse Conduit* — Moves with the `pulse` flag gain `1.25×` Base Power, and `once: 'trainer'` per battle (2/battle at Lv 45) **Read Aura** reveals one foe's queued move and target before you lock in your turn.
12. **Chosen (Warlock):** *Pact of the Herald* — Bind to a Legendary Patron and mark one party Pokémon as your **Herald**: it gains STAB on the Patron's type (`force_stab` unlocked for holders) plus the Patron's passive Minor Boon, and `once: 'trainer'` at Lv 45 channels the Patron's Ability (`set_ability`).

---

## 4. Unresolved Disagreements for Kendon to Decide

1. **Trainer Action Economy Model:**
   - **Option A (Per-Feature `once: 'trainer'` Charges):** Only active class features show a `1/battle` (or `2/battle`) Command chip; passive classes have no extra resource bar.
   - **Option B (Universal "Calls" Pool):** Every trainer gets 2–3 shared "Calls" per battle at Level 1, and all 12 classes are redesigned to spend Calls.
2. **Default Capstone Party Level:**
   - **Option A (`1 / 15 / 30 / 45 / 60`):** Capstone unlocks at Level 60 so standard campaigns reach it before the credits roll.
   - **Option B (`1 / 15 / 30 / 50 / 75`):** Capstone unlocks at Level 75, reserved for post-game / Legendary tiers.
3. **Do Party-Level Milestones Grant ASIs / Second Feats?**
   - **Option A (Class-Only Tree):** Ability scores and Origin Feats are fixed at Level 1 creation; milestones only unlock Class/Specialty features.
   - **Option B (D&D Hybrid):** Levels 30 and 60 also grant a `+2` Ability Score Improvement (or a second Origin Feat).
4. **Multi-Player vs. Solo Boss Command Scaling:**
   - **Option A (Boss Scaling):** A Boss NPC receives **1 Trainer Command charge per opposing player trainer**.
   - **Option B (Side Cap):** The player side shares a limit of **1 Trainer Command per round across the whole team**.
5. **Partner Pair Synergy Scope in Co-op Battles:**
   - **Option A (Per-Trainer Party Only):** Both halves of a Partner Pair (e.g., Plusle + Minun) must be in the same trainer's 6-Pokémon party.
   - **Option B (Co-op Field Pairs):** Partner Pairs trigger whenever both species are on the allied field together, even if owned by two different players.
