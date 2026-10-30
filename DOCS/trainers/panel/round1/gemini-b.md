# Trainer System Proposal — Panellist `gemini-b`

## 1. Overall Structure & Progression

### Architectural Fit: One Carrier, Zero Special Paths
Following `TARGET.md` (§10, View B2, View E), every Origin trait, Area trait, Background feat, Class feature, Specialty, and Party Synergy is stored as a **Trainer Skill** entity (`RefKind = 'skill'`, `RuleOwner = 'skill'`) carrying standard `rules: Rule[]`.
- At battle launch, `buildCombatants` collects a trainer’s unlocked features and active Party Synergies into **side-scoped trainer auras** (`{trainer_id, skill_id, rules}`).
- Non-battle hooks use the existing `on_catch_attempt` (`engine/catching.ts`), `on_bag_use` (`engine/bagItems.ts`), and Rest flows (`TARGET.md` Decision 16).
- **Locked Formulas Respected:** Nothing permanently alters `calcHp` or `calcStat` on saved Pokémon instances (`TARGET.md` §2). All combat stat or damage shifts run dynamically through `RuleDictionary.ts` actions so official (`O`) and homebrew parity (`P`) tests stay deterministic.

### Character Creation: The Level-1 Tripod (SRD 5.2.1 Layout)
1. **Origin (Region + Area):** Replaces SRD Species. Grants **no ability score bonuses**. A trainer picks one **Area** (which automatically grants its parent **Region** trait). Origins focus on world grounding, catching (`on_catch_attempt`), rests, exploration, and a light flavour ribbon.
2. **Background:** Grants **Ability Score Increases** (`+2/+1` or `+1/+1/+1` across three listed abilities, max 20), **two Roleplay Proficiencies** (displayed as modifier badges on the trainer sheet), and **one Origin Feat**.
3. **Class (1 of 12, no multiclassing):** Grants a **Core Mechanic** at Party Level 1 and unlocks a **5-tier skill tree** tied to the shared **Party Level (1–100)**.

### The Party-Level Skill Tree & Unlock Milestones
Instead of a flat linear list, each Class is a compact tree with **5 milestone unlocks** aligned to natural Pokémon evolution and campaign beats:

| Party Level | Milestone Tier | What Unlocks |
|---|---|---|
| **Level 1** | **Core Identity** | Origin (Region + Area), Background (+2/+1 & Origin Feat), and **Class Core Mechanic**. |
| **Level 15** | **Tier 1 + Specialty** | **Specialty Choice** (locks in the class’s `[trainer.*]` parameter or subclass style) + **Tier 1 Feature**. |
| **Level 30** | **Tier 2 (Evolved Stage)** | **Tier 2 Feature** (or pick 1 of 2 branch nodes: *Aggressive* vs *Tactical*). |
| **Level 50** | **Tier 3 (League Standard)** | **Tier 3 Feature** (major active Trainer Command or aura upgrade). |
| **Level 75** | **Tier 4 (Master Capstone)** | **Tier 4 Capstone** (build-defining peak ability for endgame / legendary play). |

### The Trainer Command Rule (Tabletop Pacing Guardrail)
Passive class features fire automatically via existing engine triggers (`passive`, `on_enter_field`, `on_switch_out`, etc.). Active mid-battle trainer callouts use a single unified resource:
- **1 Trainer Command per Turn:** A trainer may toggle at most **one** `on_trainer_action` chip per turn (alongside their Pokémon’s move, similar to the Mega Evolution toggle).
- **1/Battle Charges:** Each active Tier feature is limited to `once: 'battle'` (or `once: 'switch_in'`). Players never track multi-turn cooldown spreadsheets at the table.

---

## 2. The 12 Classes

Every feature below cites the exact `RuleDictionary.ts` / `propertyActions.ts` IDs it uses, or names the minimal extension from §7 (marked with `*`).

### 1. Ace Trainer *(SRD: Fighter)*
- **Fantasy:** The disciplined gym challenger who pushes a signature elemental type—or coverage moves of that type—beyond normal limits.
- **Specialty (Lv 15):** Pick a primary elemental type (`[trainer.primary_type]*`).
- **Core Mechanic (Lv 1) — *Type Mastery*:**
  - Your Pokémon of your chosen type (`check_type`) upgrade their STAB on moves of that type (`check_move_type`) from `1.5×` to **`1.75×`** (`passive` + `modify_stab_multiplier: 1.75`).
  - Your off-type Pokémon (`check_type: Not Equal To`) gain **`1.2×` Base Power** (`multiply_base_power: 1.2`) when using coverage moves of your chosen type (`check_move_type`).
- **Tier Features:**
  - **Lv 15 (*Second Wind*):** Once per battle (`once: 'battle'*`), on `on_hp_drops_below` (`threshold: 50`), a Pokémon of your Specialty type restores **25% Max HP** (`restore_hp: Percent Max HP, 25`) and clears lowered stat stages (`restore_lowered_stats`).
  - **Lv 30 (*Dual Discipline*):** Choose a second Specialty type (gaining *Type Mastery*), **or** upgrade your single Specialty type’s STAB to **`2.0×`** (`modify_stab_multiplier: 2.0`).
  - **Lv 50 (*Action Surge*):** `on_trainer_action*` (`once: 'battle'`): Your active Pokémon raises its highest effective stat by +1 stage (`boost_highest_stat: 1`) and ignores target Evasion stages (`ignore_evasion`) this turn.
  - **Lv 75 (*Unerring Ace*):** Moves of your Specialty type used by Pokémon of that type cannot miss (`passive` + `cannot_miss: Own Moves`, gated by `check_type` and `check_move_type`).

### 2. Wild Child *(SRD: Barbarian)*
- **Fantasy:** A feral instinct-driven brawler whose Pokémon fight hardest when bloodied, shrugging off recoil and phasing moves.
- **Specialty (Lv 15):** *Berserker* (recoil offense), *Totem Heart* (thick-hide mitigation), or *Stormborn* (weather fury).
- **Core Mechanic (Lv 1) — *Bloodied Frenzy*:** While at or below 50% HP (`check_hp_percent <= 50`), your Pokémon deal **`1.3×` direct attack damage** (`passive` + `multiply_damage: 1.3`, `step: 'Attack'`, gated by `check_move_is_direct_damage`), cannot be forced out (`block_forced_switch`), and are immune to flinching (`immunity: Status Conditions, flinch`).
- **Tier Features:**
  - **Lv 15 (*Reckless Momentum*):** Moves with the `recoil` flag (`check_move_flag: recoil`) gain **`1.2×` Base Power** (`multiply_base_power: 1.2`), and your Pokémon ignore recoil damage while at or below 50% HP (`recoil_immunity` gated by `check_hp_percent <= 50`).
  - **Lv 30 (*Feral Forager*):** Your Pokémon eat 25% pinch berries at 50% HP (`berry_pinch_threshold: 50`) and ignore entry hazards when holding a Berry or no item (`bypass_hazard: all` gated by `check_held_item: A Berry / No Item`).
  - **Lv 50 (*Rage Adrenaline*):** On `on_hp_drops_below` (`threshold: 50`, `once: 'battle'` per Pokémon), cure major status (`cure_status: major`) and gain **+1 Speed** (`modify_stat: Speed, +1`).
  - **Lv 75 (*Undying Fury*):** Once per battle (`once: 'battle'`), when a hit would KO your Pokémon, it survives at **1 HP** even from below full HP (`survive_fatal_hit` with `require_full_hp: false*`).

### 3. Black Belt *(SRD: Monk)*
- **Fantasy:** A martial artist who weaponizes priority brackets, contact strikes, and disciplined counter-hits.
- **Specialty (Lv 15):** *Open Hand* (`punch` moves), *Kensei* (`slicing` moves), or *Shadow Step* (pivot strikes).
- **Core Mechanic (Lv 1) — *Ki Focus*:**
  - **Discipline (`passive`):** Contact and Fighting moves (`check_move_flag: contact` / `check_move_type: fighting`) gain **+1 critical-hit stage** (`boost_critical_stage: 1`) on the user’s first turn on the field (`check_turns_on_field == 0`).
  - **Focus Strike (`on_trainer_action*`, `once: 'battle'`):** Grant your Pokémon’s queued Physical or Status move **+1 priority** (`modify_priority: 1`) this turn.
- **Tier Features:**
  - **Lv 15 (*Martial Arts*):** Moves with the `punch` or `slicing` flag (`check_move_flag`) gain **`1.15×` Base Power** (`multiply_base_power: 1.15`), and your 2–5 hit moves strike at least **4 times** (`multi_hit_min: 4`).
  - **Lv 30 (*Deflect & Counter*):** On `on_protect_hit`, when your Pokémon blocks a move with a Protect-style move, the attacker loses **1 Defense stage** (`modify_stat: attacker, Defense, -1`) and takes **1/8 Max HP** (`deal_damage: attacker, Percent Max HP, 1/8`).
  - **Lv 50 (*Pressure Points*):** Gain a second *Focus Strike* per battle. Your Pokémon’s Fighting and `contact` moves ignore the target’s positive Defense stages (`ignore_defense_stages`).
  - **Lv 75 (*Twin Palm*):** `on_trainer_action*` (`once: 'battle'`): Your Pokémon’s single-hit `contact` move strikes a second time at **50% damage** (`multi_hit_parental_bond: 0.5`) and pierces protection (`contact_ignores_protect`).

### 4. Scout *(SRD: Rogue)*
- **Fantasy:** An ambush tactician who dominates turn-one tempo, steals items, and pivots before retaliation lands.
- **Specialty (Lv 15):** *Assassin* (turn-one burst), *Thief* (item disruption), or *Skirmisher* (hit-and-run pivots).
- **Core Mechanic (Lv 1) — *Ambush*:** On a Pokémon’s first turn on the field (`check_turns_on_field == 0`), its attacks against a target that still has to act this turn (`check_will_move: target, Equal To`) deal **`1.25×` damage** (`multiply_damage: 1.25`, `step: 'Damage'`) and gain **+1 critical-hit stage** (`boost_critical_stage: 1`).
- **Tier Features:**
  - **Lv 15 (*Cutpurse*):** Once per battle (`once: 'battle'`), on `on_attack_hit` with a `contact` move (`check_move_flag: contact`) while `check_turns_on_field == 0`, steal or knock off the target’s item (`pickpocket_steal`).
  - **Lv 30 (*Smoke Bomb*):** `on_trainer_action*` (`once: 'battle'`): After your Pokémon’s move resolves on `on_after_move`, it immediately switches out (`pivot_move`).
  - **Lv 50 (*Blindside*):** Attacks that qualify for *Ambush* (`check_turns_on_field == 0` + `check_will_move`) bypass Substitute and screens (`infiltrates`) and cannot miss (`cannot_miss: Own Moves`).
  - **Lv 75 (*Deathblow*):** Once per battle (`once: 'battle'`), your Pokémon’s first *Ambush* hit is a **guaranteed critical hit** (`always_critical`).

### 5. Pokémon Ranger *(SRD: Ranger)*
- **Fantasy:** A wilderness patroller and Capture Styler expert who commands field weather/terrain and marks apex quarries.
- **Specialty (Lv 15):** Pick a Favoured Biome Pair (e.g., *Coast & Rain*, *Forest & Grassy*, *Mountain/Desert & Sand*, *Tundra & Snow*).
- **Core Mechanic (Lv 1) — *Capture Styler & Fieldcraft*:**
  - **Capture Styler (`on_catch_attempt`):** Adds **`+30` to base catch rate** (`catch_rate_modifier: 30`, ~`+3` to `+4` on the d20 roll) when `check_catch_situation` matches your Favoured Biome, or **`+15`** elsewhere.
  - **Extended Field (`passive`):** Weather and Terrain set by your Pokémon last **8 turns** instead of 5 (`extend_field_duration: Weather / Terrain, 8`).
- **Tier Features:**
  - **Lv 15 (*Hunter’s Quarry*):** On `on_enter_field` (`once: 'battle'`), apply a *Quarry* volatile status (`apply_status`) to an opposing Pokémon: your side’s attacks against it deal **`1.15×` damage** (`multiply_damage: 1.15`) and ignore Evasion (`ignore_evasion`).
  - **Lv 30 (*Biome Stride*):** Choose a second Favoured Biome Pair. While any Weather or Terrain is up (`check_weather` / `check_terrain`), your Pokémon take no sand/hail chip (`immunity: Sandstorm Damage / Hail Damage`) and gain **`1.15×` Speed** (`multiply_stat: Speed, 1.15`).
  - **Lv 50 (*Wild Call*):** `on_trainer_action*` (`once: 'battle'`): Call a wild companion assist to immediately set your Specialty’s Weather (`set_weather`, 5 turns), Terrain (`set_terrain`, 5 turns), or clear hazards (`remove_hazards: User Side`) without using your Pokémon’s action.
  - **Lv 75 (*Apex Pacifier*):** On `on_enter_field` (`once: 'battle'`), clear all foes’ positive stat stages (`reset_stat_stages: all_enemies`), and your Pokémon’s attacks leave wild targets at **1 HP** (`leave_one_hp`) whenever you toggle *Styler Mercy* on the attack.

### 6. Breeder *(SRD: Druid)*
- **Fantasy:** A caretaker of genetics, Berries, friendship, and unevolved (NFE) potential who turns natural growth into resilience.
- **Specialty (Lv 15):** *Botanist* (Berry mastery), *Pedigree* (Egg moves & NFE), or *Caretaker* (switch-in recovery).
- **Core Mechanic (Lv 1) — *Raised Right*:**
  - **Lineage & Care:** Your Pokémon can learn any move from their species’ **Egg Move** pool on level-up or Full Rest, and double all friendship gains.
  - **Everstone Bond & Harvest (`passive`):** Your Pokémon that can still evolve (`check_nfe: Equal To`) gain **`1.2×` Defense and Sp. Def** (`multiply_stat: Defense / Sp. Def, 1.2`), and all your Pokémon boost Berry effects by **`1.5×`** (`berry_effect_multiplier: 1.5`).
- **Tier Features:**
  - **Lv 15 (*Second Helping*):** Once per battle per Pokémon (`once: 'battle'`), on `on_eat_berry`, the Pokémon eats that Berry again at the end of the next turn (`eat_berry_later`).
  - **Lv 30 (*Restorative Rest*):** On `on_switch_out`, your Pokémon heals **1/8 Max HP** (`restore_hp: Percent Max HP, 1/8`).
  - **Lv 50 (*Master Orchard*):** Upgrades `berry_effect_multiplier` to **`2.0×`** (full Ripen), and once per battle on `on_turn_end`, a Pokémon that consumed its Berry regains it (`restore_item`).
  - **Lv 75 (*Hidden Potential*):** Your Pokémon may freely toggle between their standard Ability and **Hidden Ability** during any Rest, and once per battle on `on_enter_field`, an NFE or max-friendship Pokémon gains **+1 to all stats** (`modify_stat` +1 Atk/Def/SpA/SpD/Spe).

### 7. Medic *(SRD: Cleric)*
- **Fantasy:** A frontline triage doctor who supercharges healing moves, purges status ailments, and keeps the squad standing.
- **Specialty (Lv 15):** *Field Surgeon* (bag medicine tempo), *Purifier* (status immunity), or *Life Channeler* (drain & pulse heals).
- **Core Mechanic (Lv 1) — *Combat Triage*:**
  - **Triage Priority (`passive`):** Your Pokémon’s healing moves (`check_move_flag: heal`) gain **+1 priority** (`modify_priority: 1`) and restore **`1.25×` HP** (`draining_boost: 1.25`).
  - **Swift Dose (`on_trainer_action*`, `once: 'battle'`):** Use a non-Revive bag medicine (`on_bag_use`) without spending your Pokémon’s move for the turn.
- **Tier Features:**
  - **Lv 15 (*Sterile Switch*):** Once per battle (`once: 'battle'`), on `on_enter_field`, your Pokémon cures its major status (`cure_status: major`) and clears lowered stats (`restore_lowered_stats`).
  - **Lv 30 (*Fortifying Medicine*):** Whenever you use a bag heal (`on_bag_use`) on a Pokémon, it also gains **+1 Defense and +1 Sp. Def** (`modify_stat`), and `revive` items restore **75% HP** instead of 50%.
  - **Lv 50 (*Ward of Vitality*):** Gain a second *Swift Dose* charge per battle. On `on_turn_end` (`once: 'battle'`), cure one status across `ally_party` (`cure_status: ally_party, major`).
  - **Lv 75 (*Miracle Resuscitation*):** `on_trainer_action*` (`once: 'battle'`): Revive a fainted party member at **50% Max HP** (`revive_party_member: 50`) and heal `all_allies` on the field for **25% Max HP** (`restore_hp: all_allies, Percent Max HP, 25`).

### 8. Guardian *(SRD: Paladin)*
- **Fantasy:** A sworn protector whose Pokémon intercept hits for allies in free-roaming battles and anchor the frontline.
- **Specialty (Lv 15):** *Vanguard Shield* (redirection), *Oath of Vengeance* (ally-faint retaliation), or *Lightbringer* (screens).
- **Core Mechanic (Lv 1) — *Bodyguard’s Oath*:**
  - **Intervene (`on_trainer_action*`, `once: 'battle'`):** Your active Pokémon draws all single-target foe moves this turn (`redirect_moves`) and takes **`0.75×` damage** (`multiply_damage: 0.75`, `owner: 'Target'`).
  - **Avenging Duty (`on_ally_faint`):** When an ally faints, your active Pokémon gains **+1 Attack and +1 Defense** (`modify_stat`).
- **Tier Features:**
  - **Lv 15 (*Consecrated Screens*):** `Reflect`, `Light Screen`, `Aurora Veil`, and `Safeguard` set by your Pokémon last **7 turns** (`extend_field_duration: Side Condition, 7`).
  - **Lv 30 (*Tempered Plate*):** Gain a second *Intervene* charge per battle. In addition, the first super-effective hit (`check_type_effectiveness: Super Effective`) each of your Pokémon takes per battle deals **`0.75×` damage** (`multiply_damage: 0.75`, `once: 'battle'`).
  - **Lv 50 (*Aura of Resolve*):** While your Pokémon is active (`passive`, `owner: 'Target Side'`), allies on your side ignore foe-inflicted stat drops (`ignore_stat_drops: all`, `mold_breaker_immune: true`).
  - **Lv 75 (*Aegis of Champions*):** `on_trainer_action*` (`once: 'battle'`): Grant your side `protect_side` for 1 turn (blocks foe attacks aimed at your side; broken by Feint via `broken_by_feint`) and boost `all_allies` Defense and Sp. Def by +1 (`modify_stat`).

### 9. Coordinator *(SRD: Bard)*
- **Fantasy:** A contest star who weaves varied move combinations, dances, and sound waves to build unstoppable momentum.
- **Specialty (Lv 15):** *Dancer* (`dance` copying), *Virtuoso* (`sound` moves), or *Trickster* (status & turn order).
- **Core Mechanic (Lv 1) — *Showtime Combo*:**
  - **Variety Streak (`passive`):** Each consecutive turn your Pokémon uses a **different move** than its last move (`[user.variety_streak]*`, capped at 3), its moves gain **`+10%` damage per step** (`multiply_damage: 1 + 0.1 * [user.variety_streak]`) and **`+5%` accuracy per step** (`modify_accuracy`). Repeating a move or switching resets the streak to 0.
  - **Opening Flourish (`on_trainer_action*`, `once: 'battle'`):** Grant a queued Status move **+1 priority** (`modify_priority: 1`).
- **Tier Features:**
  - **Lv 15 (*Stage Acoustics*):** Moves with the `sound` or `dance` flag (`check_move_flag`) gain **`1.15×` Base Power** (`multiply_base_power: 1.15`). Once per battle, when any Pokémon uses a `dance` move, your active Pokémon copies it (`copy_move_by_flag: dance`).
  - **Lv 30 (*Spotlight Encore*):** `on_trainer_action*` (`once: 'battle'`): Move an ally’s queued action to resolve immediately after your Pokémon’s action (`reorder_target: Next`).
  - **Lv 50 (*Dazzling Cadence*):** While at `variety_streak >= 2`, your Pokémon’s moves double their secondary effect chances (`secondary_chance_multiplier: 2`).
  - **Lv 75 (*Standing Ovation*):** `variety_streak` cap increases to **5** (`+50%` max), and once per battle (`on_trainer_action*`), command an ally to immediately repeat its last move (`instruct_target`).

### 10. Researcher *(SRD: Wizard)*
- **Fantasy:** A Pokédex scholar who preps a 6-move spellbook per Pokémon, scans enemy loadouts, and out-calculates type matchups.
- **Specialty (Lv 15):** *Battle Analyst* (stat & weakness exploit), *Move Historian* (tutor & library breadth), or *Field Theorist* (rooms & gravity).
- **Core Mechanic (Lv 1) — *Move Library & Scan*:**
  - **Move Library:** Each of your Pokémon maintains **6 known moves** (4 active battle moves + 2 reserve Library moves), freely swapped before battle or on any Rest.
  - **Field Scan (`on_enter_field`, `once: 'battle'`):** Your lead Pokémon reveals foes’ held items (`frisk_opponents`) and highest-BP move (`forewarn_reveal`).
- **Tier Features:**
  - **Lv 15 (*Weakness Exploit*):** On `on_enter_field` (`once: 'battle'`), your Pokémon triggers `download_boost` (+1 Atk or +1 Sp. Atk against the foe’s lower defense), and all your Pokémon’s super-effective hits (`check_type_effectiveness: Super Effective`) deal **`1.1×` damage** (`multiply_damage: 1.1`).
  - **Lv 30 (*Mid-Battle Revision*):** `on_trainer_action*` (`once: 'battle'`): Swap one of your active Pokémon’s 4 moves with one of its 2 Library reserve moves (`swap_library_move*`) and restore **5 PP** to it (`restore_pp: 5`).
  - **Lv 50 (*Room Inversion*):** `on_trainer_action*` (`once: 'battle'`): Set `Trick Room`, `Wonder Room`, or `Magic Room` for 5 turns (`set_room`) or invert a target’s stat stages (`invert_stat_stages`).
  - **Lv 75 (*Grand Unified Thesis*):** Each Pokémon may add **one Cross-Study Move** (any non-signature move matching one of its types) to its 6-move Library, and once per battle (`on_trainer_action*`), change your Pokémon’s type to resist the foe’s last move (`set_type: Resist Target Last Move`).

### 11. Aura Guardian *(SRD: Sorcerer)*
- **Fantasy:** An innate Aura sensitive who reads enemy intent before moves resolve and channels raw `pulse` energy.
- **Specialty (Lv 15):** *Empath* (telepathic foresight), *Pulse Striker* (`pulse` offense), or *Life Conduit* (HP-cost metamagic).
- **Core Mechanic (Lv 1) — *Read Aura & Pulse Conduit*:**
  - **Read Aura (`on_trainer_action*`, `once: 'battle'`):** Reveal one foe’s queued move and target before locking in your turn (`reveal_queued_move*`), and grant your Pokémon `lock_on` (next move against that foe cannot miss).
  - **Pulse Conduit (`passive`):** Moves with the `pulse` flag (`check_move_flag: pulse`) deal **`1.25×` Base Power** (`multiply_base_power: 1.25`).
- **Tier Features:**
  - **Lv 15 (*Adaptive Aura*):** Your Pokémon’s `pulse` moves and Fighting/Psychic moves use whichever offensive stat (`Attack` or `Sp. Atk`) is higher (`category_by_stat: Stats`).
  - **Lv 30 (*Aura Sphere Manifest*):** Any of your Pokémon may learn *Aura Sphere* in its move slots, and your `pulse` moves pierce Substitute (`infiltrates`).
  - **Lv 50 (*Metamagic Surge*):** Gain a second *Read Aura* charge per battle. When activating *Read Aura*, you may spend **20% of your Pokémon’s Max HP** (`deal_damage: self, Percent Max HP, 20`) to give its move this turn **`1.35×` damage** (`multiply_damage: 1.35`) and `bypass_abilities`.
  - **Lv 75 (*Omniscient Aura*):** On `on_enter_field`, `anticipation_shudder` fires automatically on all your Pokémon, and while active, your Pokémon projects an aura granting `all_allies` **`1.15×` damage** on STAB and `pulse` moves (`apply_aura`).

### 12. Chosen *(SRD: Warlock)*
- **Fantasy:** A trainer bound by pact to a Legendary, Mythical, or Paradox Patron, channelling otherworldly boons through a marked herald.
- **Specialty (Lv 15):** Pick a Patron Archetype—*Tempest*, *Nightmare*, *Chrono-Ruin*, or *Sacred Flame* (or a DM-written Patron skill).
- **Core Mechanic (Lv 1) — *Pact of the Herald*:** Designate one party Pokémon as your **Pact Herald** (changeable on a Full Rest). While it is on the field, it gains your Patron’s **Minor Boon**:
  - *Tempest (Lugia/Rayquaza):* `ignore_weather: [sun, rain]` + **`1.15×` Speed** (`multiply_stat: Speed, 1.15`) while ungrounded (`check_grounded: false`).
  - *Nightmare (Darkrai/Giratina):* On `on_turn_end`, foes with a major status take **1/16 Max HP** (`deal_damage: all_enemies, Percent Max HP, 1/16`, `only_if_status: any`).
  - *Chrono-Ruin (Dialga/Chien-Pao):* `pressure` + `resist_at_full_hp` (`once: 'battle'`).
  - *Sacred Flame (Ho-Oh/Xerneas):* Restores **1/6 Max HP** on `on_switch_out` (`restore_hp: Percent Max HP, 1/6`).
- **Tier Features:**
  - **Lv 15 (*Patron’s Invocation*):** `on_trainer_action*` (`once: 'battle'`): Your Pact Herald’s move this turn converts to your Patron’s type (`convert_move_type`), gains `bypass_abilities`, and deals **`1.2×` damage** (`multiply_damage: 1.2`).
  - **Lv 30 (*Mark of the Myth*):** On `on_enter_field` (`once: 'battle'`), your Pact Herald replaces its Ability with the Patron’s signature ability (`set_ability`, chosen from a DM-approved Patron list) until it switches out.
  - **Lv 50 (*Rift Domain*):** `on_trainer_action*` (`once: 'battle'`): Summon your Patron’s Weather (`set_weather`), Terrain (`set_terrain`), or Room (`set_room`) for 5 turns without spending your Pokémon’s move.
  - **Lv 75 (*Avatar’s Signature*):** Your Pact Herald learns the Patron’s **Signature Move** (e.g., *Sacred Fire*, *Aeroblast*, *Roar of Time*, *Dark Void*; usable `once: 'battle'`).

---

## 3. Origins: Regions & Areas

A trainer selects **one Area**, which automatically grants its parent **Region Trait** plus the **Area Trait**. No ability scores are tied to Origins.

### Official Region Traits (All 9 Regions)
| Region | Region Trait | Effect (Tabletop + Rule Hook) |
|---|---|---|
| **Kanto** | *Classic Grounding* | One extra skill proficiency; Poké Balls (standard `poke-ball`) gain `+10` `catch_rate_modifier`. |
| **Johto** | *Living Tradition* | Advantage on Apricorn/legend lore checks; status-curing Berries also heal **1/16 Max HP** (`on_eat_berry` + `restore_hp`). |
| **Hoenn** | *Wild Coasts* | Swim/climb without checks; water/forest `check_catch_situation` throws gain `+15` `catch_rate_modifier`. |
| **Sinnoh** | *Mythic Roots* | Advantage on ruins/history checks; your Pokémon take **0.5× damage** from `Stealth Rock` on their first switch-in (`once: 'battle'`). |
| **Unova** | *Metropolis Edge* | Advantage on urban/crowd Cha checks; once per battle on `on_stat_drop`, gain `+1 Speed` (`modify_stat` `once: 'battle'`). |
| **Kalos** | *Mega Heritage* | Recognises Mega Stones on sight; starts campaign with a Key Stone (or +1 friendship tier with Mega-capable species). |
| **Alola** | *Island Trials* | Alolan-form Pokémon start at max friendship; `on_enter_field` reveals if a foe carries a signature transformation or Z/Tera move. |
| **Galar** | *Stadium Nerve* | Advantage on crowd Performance checks; in Gym/Boss trainer battles, lead Pokémon gains `immunity: Ability Effects, Intimidate` Turn 1. |
| **Paldea** | *Treasure Hunt* | Extra tool/language proficiency; once per Full Rest, cook a sandwich granting `+15` `catch_rate_modifier` to one chosen type for the day. |

### Three Fully Written Example Regions & Areas

#### 1. Kanto
- **Pallet Town — *Professor’s Neighbour*:** Start with a Pokédex and one *Rare Candy*. Starter Pokémon’s STAB moves gain `1.05×` Base Power (`multiply_base_power: 1.05`) while unevolved (`check_nfe`).
- **Viridian Forest — *Bug Catcher’s Eye*:** `on_catch_attempt`: `+25` `catch_rate_modifier` when `check_type: Bug` or `check_catch_situation: Forest`. Your Bug types ignore `Sticky Web` (`bypass_hazard: sticky-web`).
- **Cerulean City — *Cascade Swimmer*:** `on_catch_attempt`: `+25` `catch_rate_modifier` on `check_type: Water`. Your Water types gain `+1 Speed` on the turn Rain starts (`on_weather_change` + `check_weather: rain`, `once: 'battle'`).
- **Saffron City — *Esper Sensitivity*:** Sense strong Psychic signatures nearby. Once per battle, your Psychic Pokémon’s first move ignores target Evasion (`ignore_evasion` on `check_turns_on_field == 0`).
- **Lavender Town — *Spirit-Touched*:** Immune to fear in haunted locations; your non-Ghost Pokémon can hit Ghost types with Normal moves at `0.5×` effectiveness (`ignore_type_immunity: [normal]` + `multiply_damage: 0.5`).
- **Cinnabar Island — *Volcano Lab Kid*:** Know fossil revival procedures; your Fire and Rock types have `modify_status_damage: burn, 0.5` (`Heatproof`-lite).

#### 2. Johto
- **New Bark Town — *Winds of Beginning*:** Rests taken outdoors in Grassland/Forest count as a **Rest** (heals HP and status) instead of a Quick Rest.
- **Violet City — *Sprout Tower Initiate*:** Advantage on checks to calm restless Pokémon; on `on_turn_start` Turn 1, your lead Pokémon cannot flinch (`immunity: Status Conditions, flinch` when `check_turns_on_field == 0`).
- **Ecruteak City — *Bell Tower Keeper*:** Know the tales of the Legendary Beasts; `on_catch_attempt` gains `+30` `catch_rate_modifier` on burned, paralyzed, or sleeping targets (`check_status: Any Status`).
- **Olivine City — *Lighthouse Hand*:** Skilled sailor; Electric and Steel moves used by your Pokémon have `modify_accuracy: 1.1` in Rain or Fog (`check_weather`).
- **Blackthorn City — *Dragon Clan Scion*:** Dragon-type Pokémon never disobey you regardless of level gap, and your Dragon moves deal `1.1×` damage against fellow Dragon types (`check_type: target, dragon`).

#### 3. Sinnoh
- **Twinleaf Town — *Lakefront Upbringing*:** Advantage on foraging checks near lakes; once per battle, when your Pokémon drops below 25% HP (`on_hp_drops_below: 25`), it restores **10% Max HP** (`restore_hp`).
- **Oreburgh City — *Coal Mine Delver*:** Darkvision-equivalent navigation in caves; `on_catch_attempt` gains `+25` `catch_rate_modifier` in `Cave` or `Mountain` situations (`check_catch_situation`), and your Rock/Steel Pokémon ignore Sandstorm chip (`immunity: Sandstorm Damage`).
- **Eterna City — *Ancient Forest Lore*:** Identify Fossils and Grass/Ghost habitats on sight; Grass moves used by your Pokémon on Turn 1 (`check_turns_on_field == 0`) gain `1.1×` Base Power (`multiply_base_power: 1.1`).
- **Hearthome City — *Contest Hall Regular*:** Start with a Poffin Case; your Pokémon’s first Status move each battle cannot be blocked by `Taunt` (`once: 'battle'`).
- **Snowpoint City — *Blizzard Watcher*:** Cold-weather gear proficiency; your Pokémon take no Hail damage (`immunity: Hail Damage`) and gain `+25` `catch_rate_modifier` on Ice types (`check_type: Ice`).

---

## 4. Backgrounds & Origin Feats

Each Background grants **+2/+1** (or **+1/+1/+1**) across its three listed abilities, two roleplay skills, and an **Origin Feat** built as a `TrainerSkill` rule:

| Pokémon Background (SRD) | Abilities | Roleplay Skills | Origin Feat & Exact Rule Implementation |
|---|---|---|---|
| **Shrine Keeper** *(Acolyte)* | Int, Wis, Cha | Insight, Legends/Religion | **Move Tutor’s Pupil:** During any Full Rest, one party Pokémon may learn one move from its PokéAPI Tutor learnset. In battle, once per battle, restore **2 PP** (`restore_pp: 2`) when a move hits 0 PP (`check_move_out_of_pp`). |
| **Ex-Grunt** *(Criminal)* | Dex, Con, Int | Sleight of Hand, Stealth | **Lookout:** Your Pokémon automatically win `speedTie_*` table rolls against NPC foes (`wins_speed_tie*` passive property). |
| **Lab Assistant** *(Sage)* | Con, Int, Wis | Pokémon Lore, History | **Field Researcher:** On `on_enter_field`, your lead Pokémon reveals the opposing lead’s **Ability** in the battle log (`reveal_ability*`, `once: 'battle'`). |
| **Ex-Ranger / Guard** *(Soldier)* | Str, Dex, Con | Athletics, Intimidation | **Hard Hitter:** Once per battle (`once: 'battle'`), your Pokémon’s attack uses the maximum damage roll (`100%` randomizer instead of `85–100%`, via `max_damage_roll*` on `on_damage_calculation`). |
| **Breeder’s Kid** *(Artisan)* | Con, Wis, Cha | Animal Handling, Nature | **Warm Incubator:** Eggs hatch in half the milestones; on `on_enter_field` (`once: 'battle'`), cure `Sleep` or `Freeze` on your lead (`cure_status`). |
| **Gym Trainee** *(Athlete)* | Str, Dex, Cha | Acrobatics, Athletics | **Regulation Grit:** Once per battle on `on_stat_drop`, bounce the stat drop back or negate it (`ignore_stat_drops` `once: 'battle'`). |
| **Contest Kid** *(Entertainer)* | Dex, Wis, Cha | Performance, Persuasion | **Crowd Pleaser:** Prize money (`TARGET.md` Decision 19) increases by **+20%**; on `on_foe_ko` (`once: 'battle'`), gain **+1 Speed** (`modify_stat`). |
| **Harbour Fisher** *(Sailor)* | Str, Con, Wis | Survival, Perception | **Master Angler:** Fishing encounters never whiff; `on_catch_attempt` gains `+20` `catch_rate_modifier` when `check_catch_situation: In or On Water`. |

---

## 5. Party Synergies

### Counting Rules & Strict Target Scope
- **How Counted:** Evaluated across the trainer’s **party of up to 6 Pokémon** at battle launch (`buildCombatants`), counting **distinct species** (3 Pikachu count as 1 species) so players cannot cheese synergies with duplicate catches. Fainted party members still count during that battle so a mid-turn KO never alters damage math mid-resolution.
- **Who Gets It (Binding):** Every Synergy rule is a `side` rule whose conditions **check `self` (`check_type` or `check_species`)**. Only the Pokémon that contribute to the synergy receive the buff while on the field.

| Synergy Name | Party Requirement (Distinct Species) | Who Is Affected (`self` filter) | Exact Battle Effect (Rule Engine) |
|---|---|---|---|
| **Elemental Triad** | **3–5 Pokémon** sharing Type `T` | Only party Pokémon with `check_type == T` | Moves of Type `T` (`check_move_type == T`) gain **`1.1×` Base Power** (`multiply_base_power: 1.1`). |
| **Monotype Devotion** | **6 Pokémon** sharing Type `T` | All 6 Pokémon (`check_type == T`) | Replaces *Elemental Triad*: Moves of Type `T` gain **`1.15×` Base Power**, and once per battle per Pokémon, reduce a super-effective hit by **`0.85×`** (`multiply_damage: 0.85`, `once: 'battle'`). |
| **Eeveelution Bouquet** | **4+ Pokémon** in `{eevee, vaporeon, jolteon, flareon, espeon, umbreon, leafeon, glaceon, sylveon}` | Only those Eeveelution species (`check_species`) | On `on_enter_field` (`once: 'battle'` per Pokémon), copy one positive stat stage from the switching-out ally (`copy_ally_stat_stages`), and gain **`1.1×` Sp. Def and Defense** (`multiply_stat: 1.1`). |
| **Plus & Minus Duo** | **Plusle + Minun** in party | Plusle and Minun (`check_species`) | Gain **`1.3×` Sp. Atk** (`multiply_stat: Sp. Atk, 1.3`) even in 1v1 battles, and `Helping Hand` / Electric moves grant the partner `+1 Speed` on switch-in. |
| **Eon Bond** | **Latias + Latios** in party | Latias and Latios (`check_species`) | When one faints (`on_ally_faint`) or switches into the other, the survivor gains **+1 Sp. Atk and +1 Sp. Def** (`modify_stat`, `once: 'battle'`). |
| **Celestial Eclipse** | **Solrock + Lunatone** in party | Solrock and Lunatone (`check_species`) | Both gain **`1.2×` Defense and Sp. Def** (`multiply_stat: 1.2`), and setting `Trick Room` or `Cosmic Power` lasts +2 turns (`extend_field_duration`). |
| **Dojo Rivals** | **Throh + Sawk** in party | Throh and Sawk (`check_species`) | Fighting moves gain **`1.15×` Base Power** (`multiply_base_power: 1.15`) and `ignore_defense_stages`. |
| **Firefly Chorus** | **Volbeat + Illumise** in party | Volbeat and Illumise (`check_species`) | `Tail Glow`, `Encore`, and `Tailwind` set by either also apply a **1/16 Max HP heal** at `on_turn_end` to Bug allies for 3 turns. |

---

## 6. Balance & DM Controls

### Why This Preserves 1:1 Showdown Parity
1. **No Action-Economy Breaking:** The draft’s most dangerous ideas—free switch-outs without spending a turn (*Scout* Lv 10), every-turn free bag items (*Medic* Lv 1), and unconditional crits on every slower foe (*Scout* Lv 75)—are replaced by **Turn-1 entry windows (`check_turns_on_field == 0`)** and **`once: 'battle'` Trainer Commands**.
2. **Bounded Multipliers:** Passive class damage boosts sit at **`1.15×–1.3×`** (Expert Belt / Life Orb scale) and require an active play condition (HP threshold, Turn-1 ambush, move-variety streak, or `pulse`/`recoil` flag). Synergies cap at **`1.1×–1.15×`** so they reward themed teams without eclipsing held items or abilities.
3. **Symmetric NPC Boss Support:** Because Classes, Origins, and Synergies compile to standard `TrainerSkill` rules, a DM can assign *Ace Trainer (Dragon, Lv 50)* to Lance or *Chosen (Giratina, Lv 75)* to Volo in two clicks.

### DM Tuning Tools
- **Campaign Override & Ban (`TARGET.md` Decision 1 & 4):** Every Class node, Origin, Feat, and Synergy appears in the **Trainers** tab editor. A DM can patch any multiplier via `overrides_id` or toggle a class/feat off for the campaign.
- **Campaign Settings > Trainer Power Mode:**
  - *Full Progression (Default):* Core + Lv 15/30/50/75 tiers active.
  - *Core Only (Low-Magic / Strict Showdown):* Only Lv 1 Core + Synergies active in battle.
  - *Out-of-Battle Only:* Catching, Rest, and Origin perks active; battle `skill` rules muted for strict VGC tournament battles.
- **Ability Scores Toggle (*Ability scores affect Pokémon handling*, default off):** When enabled, adds `Dex` or `Wis` modifier (`-1` to `+5`) to `calculateCatchMechanics.additionalModifier`, `Cha` modifier to friendship gains (`+1` per gain per `+2` Cha mod) and obedience checks (`DC = 10 + (pokemon.level - party.level)`), keeping ability scores completely out of battle damage math.

---

## 7. Minimal Engine Extensions Needed

Out of the entire proposal, **85% works with today’s 29 events, 59 conditions, and 228 actions**. The complete list of new engine primitives required is just **8 small items**:

1. **Event `on_trainer_action`** *(already proposed in `TARGET.md` §B2/§C)*: Fired in the trainer/switch priority bracket when a player activates their 1/turn Trainer Command chip.
2. **Rule Lifespan `once: 'battle' | 'switch_in'` on `Rule`**: Standardises once-per-battle and once-per-switch-in gating on trainer skill rules without needing custom `check_combatant_field` strings for every tier node.
3. **Condition `check_party_type_count`** (`type_value: ref(type)`, `min_count: number`): True when `self` has `type_value` **and** `self`’s trainer party has at least `min_count` distinct species of `type_value`.
4. **Condition `check_party_species_set`** (`species_ids: ref(species)[]`, `min_count: number`, `include_forms: boolean`): True when `self` is in `species_ids` **and** `self`’s party contains at least `min_count` distinct species from `species_ids`.
5. **Variable `user.variety_streak` in `VARIABLES`**: Integer (`0–5`) counting consecutive turns `self` has executed a move different from its previous move (inverse of existing `user.move_streak`).
6. **Formula Tokens `[trainer.str_mod]`..`[trainer.cha_mod]` & `[trainer.primary_type]`** *(proposed in `TARGET.md` §10)*: Exposes trainer ability modifiers and Specialty picks to `evaluateFormula` and conditions.
7. **Action `swap_library_move`**: Swaps one of `self`’s 4 active moves with one of its 2 reserve `library_moves` (Researcher Lv 30).
8. **UI/Inspection Actions `reveal_queued_move`, `reveal_ability`, `wins_speed_tie`, `max_damage_roll`**: Lightweight hooks into existing `dmOverrides` (`speedTie_*`, `expectedDamage_*`, and battle log badges) for Aura Guardian and Background Origin Feats. *(Plus adding `require_full_hp?: boolean` to existing `survive_fatal_hit` for Wild Child Lv 75).*

---

## 8. Top 3 Risks & Open Questions for Kendon

1. **Multi-Trainer Action Economy in Free-Roaming Battles (Risk + Question):**
   In a 4-player vs. 1-Boss battle (`TARGET.md` Decision 12), if all 4 players fire a `once: 'battle'` Trainer Command on Turn 1 against a solo Boss, the Boss eats four stacked trainer surges at once.
   - *Question:* Should Boss NPCs automatically get **1 Trainer Command charge per opposing player trainer**, or should the party share a limit of **1 Trainer Command per side per turn**?
2. **Skill Tree Shape at Lv 15 / 30 / 50 / 75 — Linear vs. 2-Choice Branches (Question):**
   Right now each tier (15, 30, 50, 75) grants one signature feature, with the Lv 15 Specialty acting as the main branch.
   - *Question:* Do you want each tier (30, 50, 75) to offer an **A or B choice node** (2 rules per tier, pick 1, respec on a Full Rest), or keep the tree **1 fixed feature per tier + Specialty** so the data stays half the size?
3. **Cross-Learnset Moves in *Researcher* & *Chosen* vs. Compendium Purity (Risk + Question):**
   Allowing *Aura Guardian* (*Aura Sphere*), *Chosen* (Patron signature move), and *Researcher* (Lv 75 Cross-Study move) to teach a move outside a species’ PokéAPI learnset is hugely exciting for builds, but bypasses normal learnset validation.
   - *Question:* Should class-granted moves sit in a dedicated **5th “Class Move” badge/slot** (or tagged `source: 'class'` so they are removed if the trainer changes class), rather than writing into the permanent `moves[]` array?
