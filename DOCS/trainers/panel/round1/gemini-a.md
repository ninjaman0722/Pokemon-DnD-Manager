# Trainer System Proposal (`gemini-a`)

## 1. Overall Structure & Progression Architecture

### Architectural Principle: Everything Is a `TrainerSkill` Carrier
No parallel class engine should be built. Every **Origin (Region + Area)**, **Background**, **Origin Feat**, **Class Tier**, **Specialty**, and **Party Synergy** is stored as a homebrew-compatible entity carrying `rules: Rule[]` (`owner: 'skill'`, scope `side`), ability score modifiers, and tabletop text (`TARGET.md` §10, Part 2.B2). At battle launch, `buildCombatants` compiles a trainer's unlocked nodes into side-scoped trainer auras. Rules filter which Pokémon they affect through standard conditions (`check_type`, `check_species`, etc.).

### The Five-Tier Party-Level Curve (Levels 1–100)
Because there is no trainer level and all caught/boxed Pokémon sync to the shared **Party Level** (`TARGET.md` Decision 20), trainer progression is a 5-tier tree gated by Party Level milestones that mirror Pokémon lifecycle breakpoints:

| Tier | Party Level | Milestone Theme | What Unlocks |
|---|---|---|---|
| **Tier 1** | **Level 1** | **Starter & Identity** | **Origin** (1 Region + 1 Area), **Background** (+2/+1 or +1/+1/+1 Ability Scores, 2 Proficiencies, **1 Origin Feat**), and **Class Core Mechanic**. |
| **Tier 2** | **Level 15** | **First Evolution / Gym Challenge** | **Class Feature (T2)** + **Specialty Choice** (1 of 2–3 subclasses that sharpens the Core Mechanic). |
| **Tier 3** | **Level 30** | **Fully Evolved Roster** | **Specialty Feature (T3)** + **Ability Score Improvement** (+2 to one score or +1/+1, cap 20). |
| **Tier 4** | **Level 50** | **Tournament / VGC Standard** | **Class Feature (T4)** — the competitive build apex. |
| **Tier 5** | **Level 75** | **Champion / Mythic** | **Class Capstone (T5)** + **Ability Score Improvement** (+2 or +1/+1, cap 20). |

*(Why 5 tiers instead of 6? Levels 10 and 20 pass too quickly in milestone play, and Levels 15 / 30 / 50 / 75 map directly to first evolution, final starter evolution, standard competitive cap, and late-game legendary arcs.)*

### How Ability Scores Fit (Campaign Toggle: *Ability Scores Affect Handling*)
Trainers keep D&D 5.2.1 ability scores (`str`, `dex`, `con`, `int`, `wis`, `cha` in [`abilityScores.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/utils/abilityScores.ts)). Battle damage math is untouched by ability scores. When the campaign toggle is **ON**, ability modifiers feed non-battle checks and specific `[trainer.<stat>_mod]` tokens:
- **STR:** Physical field obstacles (boulders, climbing, swimming currents).
- **DEX:** Added to `additionalModifier` in [`catchFormula.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/utils/catchFormula.ts) on Poké Ball throws; stealth/initiative in wild encounters.
- **CON:** Trainer stamina (travel hazards, enduring extreme weather routes without rest penalties).
- **INT:** Pokédex/Lore recall, fossil/machine operation, identifying homebrew or unseen mechanics.
- **WIS:** Spotting hidden wild Pokémon, reading nature/disposition, foraging berries/apricorns.
- **CHA:** Friendship gain bonus (+1 per gain when CHA mod $\ge +2$), shop haggling, and **Obedience checks** if commanding a borrowed or narrative-boss Pokémon above party level.

---

## 2. The 12 Trainer Classes

To keep classes **build-defining** without breaking 1:1 Showdown damage math, classes do not grant unconditional flat stat inflation. Instead, each class reshapes **team building, turn sequencing, field control, or once-per-battle Trainer Orders** (`on_trainer_action`, toggled on the FIGHT/SWITCH panel just like Mega Evolution).

*(Legend: **[E]** = Expressible today in [`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts) / [`propertyActions.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/propertyActions.ts) once `'skill'` is added to `EVENT_OWNERS`; **[X]** = Uses a named extension from §7.)*

### 1. Ace Trainer *(SRD: Fighter)*
- **Fantasy:** The disciplined gym-calibre tactician who masters a signature elemental style or balanced offensive pressure.
- **Core Mechanic (Lv 1) — *Signature Type Mastery*:** Pick one elemental type (`chosen_type`). Your Pokémon of that type upgrade their STAB on `chosen_type` moves from $1.5\times$ to $1.75\times$ (**[E]** `passive` + `check_type(self, chosen_type)` + `check_move_type(chosen_type)` → `modify_stab_multiplier(1.75)`), OR your off-type Pokémon using `chosen_type` coverage moves gain $1.2\times$ power (**[E]** `passive` + `check_type(self, Not Equal To, chosen_type)` + `check_move_type(chosen_type)` → `multiply_damage(step: 'Base Power', multiplier: '1.2')`).
- **Lv 15 (*Opening Tempo*):** Once per battle, the first `chosen_type` Pokémon you send out gains $+1$ to its highest offensive stat (`Attack` or `Sp. Atk`) on entry (**[X]** `on_enter_field`, `once_per: 'battle'` + `check_type` → `boost_highest_stat` or `download_boost`).
- **Lv 30 (*Specialty — Dual-Type Ace or Mono-Leader*):** *Dual-Type Ace* adds a second `chosen_type`. *Mono-Leader* requires $\ge 4$ party Pokémon of your primary `chosen_type` and sets a 5-turn weather/terrain matching that type on battle start (**[X]** `on_enter_field`, `once_per: 'battle'` + `check_party_composition(type_count >= 4)` → `set_weather` / `set_terrain`).
- **Lv 50 (*Press the Advantage*):** When one of your Pokémon scores a KO with a `chosen_type` move, its next move has $+1$ accuracy/crit stage (**[E]** `on_foe_ko` + `check_move_type` → `apply_status('Focus Energy')`).
- **Lv 75 (*Unerring Finisher*):** Once per battle via Trainer Order, your active Pokémon's move this turn cannot miss and ignores Protect (**[X]** `on_trainer_action`, `once_per: 'battle'` → `cannot_miss(Own Moves)` + `bypass_protection`).

### 2. Wild Child *(SRD: Barbarian)*
- **Fantasy:** A feral, instinct-driven battler whose Pokémon thrive at low HP, shrug off recoil, and refuse to be phazed.
- **Core Mechanic (Lv 1) — *Bloodied Frenzy*:** While any of your Pokémon is at $\le 50\%$ HP, it cannot be forced out by phazing moves and its physical/contact moves deal $1.3\times$ damage (**[E]** `passive` + `check_hp_percent(<= 50)` → `block_forced_switch` + `check_move_flag('contact')` + `multiply_damage(step: 'Attack', multiplier: '1.3')`).
- **Lv 15 (*Reckless Momentum*):** Your Pokémon take halve recoil damage (`crash_damage` and move recoil); when they drop below $50\%$ HP for the first time, they clear major status (**[E/X]** `on_hp_drops_below(50)`, `once_per: 'battle'` → `cure_status('major')`).
- **Lv 30 (*Specialty — Berserker Pack or Totem Heart*):** *Berserker Pack* grants $+1$ Speed stage when `on_hp_drops_below(50)` fires (**[E]** `modify_stat(Speed, +1)`). *Totem Heart* grants `ignore_stat_drops('Attack')` while below $50\%$ HP (**[E]**).
- **Lv 50 (*No Retreat, No Mercy*):** Your Pokémon ignore the Attack penalty from Burn (**[E]** `passive` → `ignore_status_effect(status: 'burn', effect: 'attack_penalty')`) and gain `recoil_immunity` while at $\le 25\%$ HP (**[E]** `passive` + `check_hp_percent(<= 25)` → `recoil_immunity`).
- **Lv 75 (*Undying Rage*):** Once per battle across your team, a Pokémon that would faint from an attack survives at $1\text{ HP}$, even from below full HP (**[X]** `passive`, `once_per: 'battle'` → `survive_fatal_hit` extended with `require_full_hp: false`).

### 3. Black Belt *(SRD: Monk)*
- **Fantasy:** A martial artist who trains Pokémon in tempo control, multi-strike discipline, and breaking defensive stances.
- **Core Mechanic (Lv 1) — *Ki Strike (Trainer Order)*:** Each of your Pokémon can use **Ki Focus** once per battle (`once_per: 'battle'`): either grant a move with Base Power $\le 60$ $+1$ Priority this turn, OR let a `contact` / `punch` / `kicking` move bypass Protect and screens (**[X]** `on_trainer_action`, `once_per: 'battle'` → `modify_priority(1)` or `contact_ignores_protect`).
- **Lv 15 (*Armor Breaker*):** Moves with the `punch`, `slicing`, or `contact` flag ignore positive Defense/Sp. Def stages on the target (**[E]** `passive` + `check_move_flag('contact')` → `ignore_defense_stages`).
- **Lv 30 (*Specialty — Iron Fist Dojo or Flowing Water*):** *Iron Fist Dojo* raises the Base Power of moves with $\le 60\text{ BP}$ by $1.25\times$ (**[E]** `passive` + `check_move_bp(<= 60)` → `multiply_base_power(1.25)`). *Flowing Water* triggers `restore_lowered_stats` when switching out (**[E]** `on_switch_out` → `restore_lowered_stats`).
- **Lv 50 (*Flurry Rhythm*):** Multi-hit moves used by your Pokémon always land at least 4 hits (**[E]** `passive` → `multi_hit_min(4)`), and you may split those hits across targets using the app's Magic-Missile allocation.
- **Lv 75 (*Inner Peace*):** Your Pokémon are immune to `flinch` and Intimidate, and gain $+1$ Speed whenever they successfully block a move with Protect/Detect (**[E]** `on_protect_hit` → `modify_stat(Speed, +1)`).

### 4. Scout *(SRD: Rogue)*
- **Fantasy:** An ambusher and hit-and-run specialist who weaponizes switching, hazards, item disruption, and turn-order advantage.
- **Core Mechanic (Lv 1) — *First-Strike Ambush*:** On a Pokémon's first turn on the field (`turns_on_field == 0`), its attacks against a target that has not yet acted this turn gain $+2$ critical-hit stages (**[E]** `passive` + `check_turns_on_field(== 0)` + `check_will_move(target, Equal To)` → `boost_critical_stage(2)`).
- **Lv 15 (*Slipstream Pivot*):** Once per battle via Trainer Order, any single-target physical attack your Pokémon lands acts as a pivot move, switching the user out after damage (**[X]** `on_trainer_action`, `once_per: 'battle'` + `on_after_move` → `pivot_move`).
- **Lv 30 (*Specialty — Saboteur or Shadow Stalker*):** *Saboteur* steals or knocks off the target's held item on the first contact hit per battle (**[E/X]** `on_attack_hit`, `once_per: 'battle'` + `check_move_flag('contact')` → `pickpocket_steal(discard: true)`). *Shadow Stalker* grants immunity to all entry hazards (`bypass_hazard`) on the first switch-in per Pokémon (**[E/X]**).
- **Lv 50 (*Dirty Tricks*):** Attacks against foes afflicted with a status condition or stat drop deal $1.2\times$ damage (**[E]** `passive` + `check_status(target, Any Status)` → `multiply_damage(1.2)`).
- **Lv 75 (*Assassinate*):** On `turns_on_field == 0`, moves against a foe that still has to move this turn are guaranteed critical hits (**[E]** `passive` + `check_turns_on_field(== 0)` + `check_will_move(target, Equal To)` → `always_critical`).

### 5. Pokémon Ranger *(SRD: Ranger)*
- **Fantasy:** A wilderness warden who reads weather and terrain, calms wild Pokémon effortlessly, and turns the environment against foes.
- **Core Mechanic (Lv 1) — *Capture Styler & Favoured Biome*:** Choose a Biome (Forest/Grass, Coast/Rain, Desert/Sand, Tundra/Snow, Cave/Rock, Urban/Electric). In catch attempts, your Styler gives $-3$ Catch DC ($+3$ modifier) (**[X]** `on_catch_attempt` → `modify_catch_dc(3)`). In battle, while your chosen weather or terrain is active, your Pokémon gain $1.2\times$ Speed and take $0.8\times$ indirect/hazard damage (**[E]** `passive` + `check_weather` / `check_terrain` → `multiply_stat(Speed, 1.2)`).
- **Lv 15 (*Nature's Call*):** Extend all weather and terrain set by your Pokémon from 5 turns to 8 turns without needing a Weather Rock/Extender (**[E]** `passive` → `extend_field_duration(turns: 8)`), plus pick a second Favoured Biome.
- **Lv 30 (*Specialty — Warden's Mark or Wild Partner*):** *Warden's Mark* applies `extra_weakness` or $-1$ Evasion to a foe hit by your lead Pokémon's first move (**[E]** `on_attack_hit` + `check_turns_on_field(== 0)` → `modify_stat(target, Evasion, -1)`). *Wild Partner* lets you temporarily recruit one wild Pokémon per rest at party level (tabletop/campaign feature).
- **Lv 50 (*Terrain Mastery*):** Grounded and Flying Pokémon on your side gain the benefits of active terrain without needing to be grounded, and ignore enemy hazard speed/stat drops (**[E]** `passive` → `ignore_stat_drops('Speed')`).
- **Lv 75 (*Apex Styler*):** Once per encounter against a non-boss wild Pokémon below $50\%$ HP, calm or capture it automatically (`auto_catch`); in trainer battles, once per battle summon your favoured weather AND terrain simultaneously on switch-in (**[E/X]** `on_enter_field`, `once_per: 'battle'` → `set_weather` + `set_terrain`).

### 6. Breeder *(SRD: Druid)*
- **Fantasy:** The nurturing caretaker who unlocks hidden genetics, egg moves, berry mastery, and bond-fuelled resilience.
- **Core Mechanic (Lv 1) — *Home-Grown Care & Berry Craft*:** Your Pokémon can learn any legal Egg Move in the Move Picker. In battle, any Berry held by your Pokémon has its effect doubled and triggers at $50\%$ HP instead of $25\%$ (**[E]** `passive` → `berry_effect_multiplier(2)` + `berry_pinch_threshold(50)`).
- **Lv 15 (*Second Harvest*):** Once per battle per Pokémon, after a Pokémon eats a Berry, it regrows and eats it a second time at the end of the next turn (**[E/X]** `on_eat_berry`, `once_per: 'battle'` → `eat_berry_later(residual_order: 28)`).
- **Lv 30 (*Specialty — Eviolite Shepherd or Caretaker's Bond*):** *Eviolite Shepherd* boosts Not-Fully-Evolved (`check_nfe`) party members' Attack and Sp. Atk by $1.25\times$ (**[E]** `passive` + `check_nfe` → `multiply_stat`). *Caretaker's Bond* heals a switching-out Pokémon for $20\%$ max HP once per switch (**[E]** `on_switch_out` → `heal_percent(20)`).
- **Lv 50 (*Genetic Awakening*):** You may freely toggle any party Pokémon between its regular Abilities and its Hidden Ability between battles; in battle, your Pokémon's abilities cannot be suppressed or overwritten (**[E]** `passive` → `unsuppressable` + `protect_ability`).
- **Lv 75 (*Everbloom Aura*):** At `on_turn_end`, every active Pokémon on your side restores $1/16$ max HP ($1/8$ if holding or having used a Berry) (**[E]** `on_turn_end(residual_order: 5)` → `restore_hp(Percent Max HP, '1/16')`).

### 7. Medic *(SRD: Cleric)*
- **Fantasy:** The combat triage specialist who keeps allies standing, purges conditions, and turns recovery into momentum.
- **Core Mechanic (Lv 1) — *Triage Protocol*:** All healing moves (`check_move_flag('heal')`) used by your Pokémon gain $+1$ Priority, and draining/healing effects restore $1.25\times$ HP (**[E]** `passive` + `check_move_flag('heal')` → `modify_priority(1)` + `draining_boost(1.25)`). Additionally, **once per battle**, using a Bag healing/status item (`on_bag_use`) happens as a free Trainer Order without spending the Pokémon's move (**[X]** `on_trainer_action`, `once_per: 'battle'`).
- **Lv 15 (*Sanctuary Switch*):** When one of your Pokémon switches in, it cures the major status of one active ally (or itself, once per battle per Pokémon) (**[E/X]** `on_enter_field`, `once_per: 'battle'` → `cure_status(target: 'all_allies', status_name: 'major')`).
- **Lv 30 (*Specialty — Combat Surgeon or Preventive Ward*):** *Combat Surgeon* makes Bag Potions/Berries also grant $+1$ Defense or Sp. Def (**[E]** `on_bag_use` → `modify_stat`). *Preventive Ward* starts a 4-turn `Safeguard` on your side on battle start (**[E/X]** `on_enter_field`, `once_per: 'battle'` → `set_side_condition('Safeguard', 4)`).
- **Lv 50 (*Emergency Defibrillator*):** Standard `Revive` items and `revive_party_member` moves used by your side restore the fainted Pokémon to $75\%$ max HP and clear its entry hazard damage on the next switch-in (**[E]** `revive(hp_percent: 75)`).
- **Lv 75 (*Miracle Pulse*):** Once per battle via Trainer Order, restore $50\%$ HP and cure all statuses across all active allies (`all_allies`) (**[X]** `on_trainer_action`, `once_per: 'battle'` → `heal_percent(target: 'all_allies', 50)` + `cure_status(target: 'all_allies', 'all')`).

### 8. Guardian *(SRD: Paladin)*
- **Fantasy:** A sworn protector whose Pokémon shield weaker teammates, punish bullies, and anchor multi-trainer battles.
- **Core Mechanic (Lv 1) — *Interception Oath (Trainer Order)*:** Once per battle (twice at Lv 30), declare **Bodyguard** on one of your active Pokémon: it draws single-target attacks aimed at a chosen ally this turn and takes $0.75\times$ damage from them (**[X]** `on_trainer_action`, `once_per: 'battle'` → `redirect_hit_to_ally(damage_multiplier: 0.75)`).
- **Lv 15 (*Aegis Screen*):** Reflect, Light Screen, Aurora Veil, and Wide/Quick Guard set by your Pokémon last $+2$ turns and reduce damage by an extra $10\%$ (**[E]** `passive` → `extend_field_duration(field: 'Side Condition', turns: 7)`).
- **Lv 30 (*Specialty — Oath of Retribution or Oath of the Phalanx*):** *Retribution* grants $+1$ Attack/Sp. Atk to your Pokémon whenever an ally faints or takes a Super Effective hit (**[E]** `on_ally_faint` → `modify_stat(Attack, +1)`). *Phalanx* grants `immunity(Critical Hits)` to all allies while your Guardian Pokémon is on the field (**[E]** `passive(owner: 'Target Side')` → `immunity('Critical Hits')`).
- **Lv 50 (*Bulwark of Conviction*):** Once per switch-in, the first Super Effective attack against your Pokémon has its damage multiplied by $0.67\times$ (**[E/X]** `on_damage_calculation`, `once_per: 'switch'` + `check_type_effectiveness('Super Effective')` → `multiply_damage(0.67)`).
- **Lv 75 (*Unbreakable Bastion*):** While your Pokémon is active, all allies on your side gain $1.2\times$ Defense and Sp. Def (**[E]** `passive` → `side_stat_multiplier(Defense, 1.2)` + `side_stat_multiplier(Sp. Def, 1.2)`).

### 9. Coordinator *(SRD: Bard)*
- **Fantasy:** A stage-savvy performer who weaves varied move combinations, dances, and sound moves into dazzling team buffs.
- **Core Mechanic (Lv 1) — *Contest Rhythm*:** Using a different move than last turn (`user.move_streak == 0`) grants your Pokémon $+10\%$ move accuracy and boosts secondary effect chances by $1.5\times$ (**[E]** `passive` → `modify_accuracy('1.1')` + `secondary_chance_multiplier(1.5)`). Using the same move twice in a row resets the rhythm.
- **Lv 15 (*Encore Performance*):** Moves with the `sound` or `dance` flag used by your Pokémon also raise a chosen ally's Speed or Sp. Atk by $+1$ stage once per switch-in (**[E/X]** `on_after_move`, `once_per: 'switch'` + `check_move_flag('sound' | 'dance')` → `modify_stat(target: 'other_allies', Speed, +1)`).
- **Lv 30 (*Specialty — Choreographer or Showstopper*):** *Choreographer* gives your active Pokémon Dancer-style copying once per battle (`copy_move_by_flag('dance')`) (**[E]**). *Showstopper* gives status moves $+1$ Priority on a Pokémon's first turn out (**[E]** `passive` + `check_turns_on_field(== 0)` + `check_move_category('Status')` → `modify_priority(1)`).
- **Lv 50 (*Spotlight Redirect*):** Once per battle via Trainer Order, force a target to act immediately after your Pokémon (`reorder_target(position: 'Next')`) OR repeat its last move (**[X]** `on_trainer_action`, `once_per: 'battle'` → `reorder_target` / `instruct_target`).
- **Lv 75 (*Grand Finale*):** When a Pokémon has used 3 different moves since switching in, its 4th distinct move deals $1.5\times$ damage and cannot miss (**[E]** `passive` + `check_moves_used` → `multiply_damage(1.5)` + `cannot_miss`).

### 10. Researcher *(SRD: Wizard)*
- **Fantasy:** An encyclopedic analyst who prepares 6-move loadouts, scouts enemy data on sight, and exploits type charts.
- **Core Mechanic (Lv 1) — *Field Compendium & 6-Slot Prep*:** Your Pokémon maintain a **6-move prepared pool** on their sheet; at battle launch (or between battles), you lock in 4 active moves. Additionally, when your lead enters battle, it reveals one foe's Ability and highest-BP move (**[E]** `on_enter_field` → `forewarn_reveal` + **[X]** `reveal_foe_info('ability')`).
- **Lv 15 (*Calculated Exploit*):** Super Effective moves used by your Pokémon deal $1.15\times$ damage (Expert Belt style) and cannot have their accuracy lowered (**[E]** `passive` + `check_type_effectiveness('Super Effective')` → `multiply_damage(1.15)`).
- **Lv 30 (*Specialty — Move Strategist or Anomaly Analyst*):** *Move Strategist* lets you swap 1 active move for a benched move from the Pokémon's 6-move pool once per battle via Trainer Order (**[X]** `on_trainer_action`, `once_per: 'battle'` → `swap_prepared_move`). *Anomaly Analyst* reveals all foes' held items on entry (`frisk_opponents`) and grants $1.2\times$ damage against foes holding an item (**[E]** `check_held_item(target, 'Any Item')` → `multiply_damage(1.2)`).
- **Lv 50 (*Counter-Thesis*):** Once per battle when a foe uses a Status move or sets a hazard/screen, bounce it back (`bounce_reflectable`) or negate it (**[E/X]**).
- **Lv 75 (*Omniscient Chart*):** Once per battle via Trainer Order, rewrite your active Pokémon's primary type (`set_type(mode: 'Resist Target Last Move')`) AND restore all PP on one move (`restore_pp`).

### 11. Aura Guardian *(SRD: Sorcerer)*
- **Fantasy:** An innate empathic channeler linked to their Pokémon's life force, sensing intent and firing unerring pulse energy.
- **Core Mechanic (Lv 1) — *Aura Resonance & Pulse Mastery*:** Moves with the `pulse` flag (Aura Sphere, Water Pulse, Dark Pulse, Dragon Pulse, Heal Pulse, Terrain Pulse) deal $1.25\times$ damage (**[E]** `passive` + `check_move_flag('pulse')` → `multiply_base_power(1.25)`). Once per battle via Trainer Order, **Sense Aura** reveals one target foe's queued move and target before you lock in your Pokémon's action (**[X]** `reveal_foe_info('queued_move')`).
- **Lv 15 (*Empathic Surge*):** You may spend $10\%$ of your active Pokémon's max HP (`hp_cost_percent: 10`) once per switch-in to boost its Sp. Atk or Attack by $+1$ stage and grant `cannot_miss('Own Moves')` for the turn (**[X]** `on_trainer_action`, `once_per: 'switch'`).
- **Lv 30 (*Specialty — Lucario Lineage or Soul-Heart Link*):** *Lucario Lineage* lets any of your Pokémon learn *Aura Sphere* or *Vacuum Wave* as a tutor move and gives Fighting/Psychic moves `infiltrates` (**[E]**). *Soul-Heart Link* triggers $+1$ Sp. Atk whenever any Pokémon on the field faints (**[E]** `on_ally_faint` / `on_foe_ko` → `modify_stat(Sp. Atk, +1)`).
- **Lv 50 (*Aura Veil Projection*):** Twice per battle, Sense Aura reveals the queued moves of **two** foes; your Pokémon also gain `mold_breaker_immune` and `bypass_abilities` on `pulse` moves (**[E]** `passive` + `check_move_flag('pulse')` → `bypass_abilities`).
- **Lv 75 (*Complete Synchrony*):** Once per battle, one of your Pokémon triggers a temporary **Bond Phenomenon** form shift (`change_form`) granting $+20$ to Attack, Sp. Atk, and Speed base stats until it switches out (**[E/X]** `on_trainer_action`, `once_per: 'battle'` → `change_form(revert_on: 'Faint or Switch Out')`).

### 12. Chosen *(SRD: Warlock)*
- **Fantasy:** A trainer bound by a fateful pact to a Legendary, Mythical, or Paradox Patron, wielding otherworldly boons with a cost.
- **Core Mechanic (Lv 1) — *Legendary Pact*:** Choose a Patron archetype (e.g., *Storm/Lugia*, *Time-Space/Sinnoh*, *Ruin/Paldea*, *Ultra/Necrozma*, or a DM-written Patron). Your lead Pokémon projects the Patron's **Minor Mark**: a passive aura or status effect tied to the Patron (e.g., *Pact of Ruin*: `stat_aura` lowering foes' Defense/Sp. Def by $0.9\times$; *Pact of the Sea*: `restore_hp` $1/16$ in Rain) (**[E]** `passive` → `stat_aura` / `apply_aura`).
- **Lv 15 (*Patron's Vessel*):** Designate one party Pokémon as your **Herald**. The Herald learns one Patron-themed move (DM-approved or from the Patron's learnset) and gains a $1.2\times$ boost to that move's type (**[E]** `passive` + `check_species` + `check_move_type` → `multiply_damage(1.2)`).
- **Lv 30 (*Specialty — Pact of the Relic, Pact of the Eclipse, or Pact of Paradox*):**
  - *Relic:* Your Herald's held item cannot be knocked off or suppressed (`sticky_hold` + `ignores_klutz`) (**[E]**).
  - *Eclipse:* Inflicting a status also drains $1/8$ HP via `leech_hp` (**[E]**).
  - *Paradox:* Automatically activates `Protosynthesis` or `Quark Drive` (`boost_best_stat`) on your Herald for 3 turns on entry (**[E]**).
- **Lv 50 (*Invocation of the Myth*):** Once per battle via Trainer Order, your Herald temporarily gains the Patron's signature Ability (e.g., `Pressure`, `Multiscale`, `Drought`, `Beads of Ruin`, `Soul-Heart`) for 3 turns (**[X]** `on_trainer_action`, `once_per: 'battle'` → `set_ability`).
- **Lv 75 (*Avatar of the Legend*):** Once per battle, your Herald may unleash the Patron's signature move (e.g., *Aeroblast*, *Roar of Time*, *Astral Barrage*) at 5 PP (`once_per: 'battle'`), AND once per campaign arc, the DM may have the Patron intervene directly in a story crisis.

---

## 3. Origins: Region + Area Structure

A trainer selects **one Area**, which automatically grants its parent **Region Trait** plus the **Area Trait** (no ability score bonuses—those live in Backgrounds per SRD 5.2.1). Both are stored as `TrainerSkill` entries so DMs can clone or create custom regions/areas.

| Region | Region Trait (All Areas in Region) |
|---|---|
| **Kanto** | **Indigo Foundation:** Gain 1 extra Skill Proficiency and $+1$ on Pokédex/Lore checks (`[INT]`). |
| **Johto** | **Living Tradition:** Advantage on checks involving shrines, Apricorns, and Legendary lore; Apricorn Balls gain $+0.5\times$ catch multiplier (`catch_multiplier`). |
| **Hoenn** | **Land & Sea:** Ignore movement/check penalties for swimming, diving, and thick jungle; Weather Rocks extend weather by $+1$ extra turn (`extend_field_duration(turns: 9)`). |
| **Sinnoh** | **Mythic Frontier:** Cold-weather acclimated; advantage on underground/ruin checks; once per battle ignore `Hail`/`Snow` or `Sandstorm` chip on your lead (`immunity`). |
| **Unova** | **Metropolis Tempo:** Advantage on Charisma checks in cities/venues; prize money earned after trainer battles is $+10\%$. |
| **Kalos** | **Lumiose Savoir-Faire:** Recognise Mega Stones on sight; once per battle, your Mega-Evolved Pokémon gains $+1$ Speed or Evasion check on the turn it transforms. |
| **Alola** | **Island Bond:** Newly caught Pokémon start at $+1$ Friendship tier; regional forms (`check_form`) gain $+1$ Catch DC bonus (`modify_catch_dc(1)`). |
| **Galar** | **Stadium Roar:** Advantage on Performance/Intimidation checks in gym/crowd battles; first switch-in per battle grants a morale badge. |
| **Paldea** | **Treasure Hunt:** Gain 1 Tool Proficiency (Cooking/Camping); Quick Rests also cure 1 major status on one party Pokémon. |

### Three Fully Written Example Regions & Areas

#### 1. Kanto
- **Pallet Town — *Professor's Protégé*:** Start the campaign with an upgraded Pokédex and 1 Rare Candy; once per session, ask the DM for a wild Pokémon's full level-up learnset.
- **Viridian Forest — *Bug Catcher's Eye*:** $+2$ to Catch rolls (`modify_catch_dc(2)` on `on_catch_attempt` + `check_type(self, 'bug')`) against Bug-type Pokémon; immunity to wild Poison powder hazards outside battle.
- **Cerulean / Vermilion — *Port Swimmer*:** $+2$ to Catch rolls against Water-types (`modify_catch_dc(2)`); swim speed equals walking speed.
- **Lavender Town — *Spirit-Touched*:** Cannot be frightened by Ghost/Dark phenomena; your non-Ghost Pokémon can hit Ghost-types for neutral damage once per battle with a Normal move (`ignore_type_immunity(['normal'])`, `once_per: 'battle'`).
- **Saffron City — *Silph Insider*:** $10\%$ discount on standard Poké Balls and medicine in shops; advantage on technology/Porygon checks.
- **Cinnabar Island — *Volcano Lab Kid*:** Can revive Fossils at a rest with lab access; $+2$ to Catch rolls against Fire and Rock types.

#### 2. Johto
- **New Bark Town — *Wind-Watcher*:** Flying and Egg Pokémon bond faster; Egg hatch steps/milestones halved.
- **Violet / Ecruteak City — *Bell Tower Initiate*:** Advantage on checks with Ghost, Psychic, and Legendary Pokémon; `cure_status` items used out of battle also restore $10\%$ HP.
- **Azalea Town — *Kurt's Apprentice*:** Craft 1 custom Apricorn Ball (Heavy, Lure, Friend, Love, Level, Fast, Moon) per Full Rest from foraged Apricorns.
- **Olivine / Cianwood — *Whirl Islands Sailor*:** Advantage on navigation and storm checks; Water and Steel party Pokémon ignore `confusion` on their first turn out (`once_per: 'battle'`).
- **Blackthorn City — *Dragon Clan Oath*:** Dragon-type Pokémon never fail Obedience checks (`[CHA]/[WIS]`) and gain $+2$ Catch modifier (`modify_catch_dc(2)`).

#### 3. Hoenn
- **Littleroot / Oldale — *Field Biologist*:** Advantage on Wisdom checks to spot hidden abilities or rare spawns in tall grass.
- **Rustboro / Mauville — *Devon Corp Tinker*:** Start with a PokéNav; Repeat Balls and Timer Balls gain $+0.5\times$ bonus (`catch_multiplier`).
- **Lavaridge / Fallarbor — *Ash-Path Hiker*:** Quick Rests in caves or hot springs cure status conditions; Fire and Ground types gain $+2$ Catch modifier.
- **Fortree City — *Canopy Ranger*:** Climb trees/cliffs without checks; Flying and Grass types start at $+1$ Friendship tier.
- **Sootopolis / Mossdeep — *Deep-Diver*:** Hold breath twice as long; Dive Balls work in any water encounter (`check_catch_situation`).

---

## 4. Backgrounds & Origin Feats

Each Background grants **+2/+1 (or +1/+1/+1)** across three listed Ability Scores (capped at 20), **two Skill Proficiencies**, and **one Origin Feat** (expressible via the rule engine).

| Background (SRD Parallel) | Ability Scores | Skills | Origin Feat & Rule Engine Implementation |
|---|---|---|---|
| **Shrine Acolyte** *(Acolyte)* | INT, WIS, CHA | Insight, History (Legends) | **Move Tutor's Pupil:** One party Pokémon may learn 1 Tutor Move from its PokéAPI tutor pool at each Party Level tier. |
| **Ex-Syndicate Grunt** *(Criminal)* | DEX, CON, INT | Stealth, Sleight of Hand | **Underhanded Initiative:** Your Pokémon automatically win `speedTie` rolls against NPC foes (**[X]** `passive` → `win_speed_ties`), and `pickpocket_steal` moves gain $+20\%$ BP. |
| **Professor's Aide** *(Sage)* | CON, INT, WIS | Arcana (Poké-Lore), Investigation | **Field Scanner:** When any wild or NPC Pokémon enters battle, immediately reveal its Ability (`reveal_foe_info('ability')` on `on_enter_field`). |
| **League Peacekeeper** *(Soldier)* | STR, DEX, CON | Athletics, Intimidation | **Veteran Command:** Once per battle, reroll / take the max damage roll ($100\%$ instead of $85\text{–}100\%$) on one attack (**[X]** `on_trainer_action`, `once_per: 'battle'` → `maximize_damage_roll`). |
| **Daycare Kid** *(Hermit/Artisan)* | CON, WIS, CHA | Animal Handling, Nature | **Nurturing Hand:** Newly caught Pokémon immediately gain 1 Egg Move of choice; `restore_hp` items in the field heal $+25\%$. |
| **Contest Starlet** *(Entertainer)* | DEX, WIS, CHA | Performance, Acrobatics | **Crowd Favourite:** Once per battle on `on_enter_field`, apply `Encore` or $-1$ Attack (`modify_stat(Attack, -1, source: 'intimidate')`) to an opposing lead. |
| **Gym Trainee** *(Guard)* | STR, CON, CHA | Athletics, Insight | **Badge Polisher:** Once per battle, ignore the first stat drop inflicted on your lead Pokémon (`ignore_stat_drops('all')`, `once_per: 'battle'`). |
| **Wild Outcast** *(Outlander)* | STR, DEX, WIS | Survival, Perception | **Tracker's Instinct:** $+2$ to all Catch rolls (`modify_catch_dc(2)`) on Turn 1 of a wild encounter (`Quick Ball` synergy). |

---

## 5. Party Synergies

### Counting & Scope Rules
- **How they are counted:** Evaluated across the **trainer's active party (up to 6 Pokémon)** at battle launch via `check_party_composition`, plus live `check_type` / `check_species` on the active combatant (`self`).
- **Strict Scope (Kendon's Binding Rule):** A synergy **only affects the participating Pokémon**. In a team of 3 Fire-types and 3 Water-types, the Fire-types get the Fire Triad bonus and the Water-types get the Water Triad bonus; a 4th non-matching Pokémon gets nothing.
- **Anti-Stacking Cap:** A single Pokémon can benefit from **at most one Type Synergy and one Species/Pair Synergy** simultaneously.

| Synergy Name | Party Requirement (`check_party_composition`) | Who Gets It (`self` filter) | Exact Battle Effect (Rule Engine) |
|---|---|---|---|
| **Elemental Triad** | $\ge 3$ party Pokémon share Type $X$ | Only party Pokémon of Type $X$ | Moves of Type $X$ gain $1.1\times$ Base Power (`passive` + `check_type(self, X)` + `check_move_type(X)` → `multiply_base_power('1.1')`). |
| **Monotype Devotion** | All party Pokémon ($\ge 4$) share Type $X$ | Only party Pokémon of Type $X$ | Replaces Triad: Type $X$ moves gain $1.15\times$ BP, and once per battle the team's first Super Effective hit taken is multiplied by $0.75\times$. |
| **Rainbow Lineup** | 6 party Pokémon with **no overlapping types** | All 6 party Pokémon | Super Effective coverage moves (`check_type(self, Not Equal To, move.type)`) deal $1.1\times$ damage (`multiply_damage(1.1)`). |
| **Eeveelution Pack** | $\ge 3$ party Pokémon with `base_species_id` / evo line `eevee` | Only `eevee` and its evolutions | On switch-in (`on_enter_field`, `once_per: 'battle'`), copy +1 of one positive stat stage from the outgoing ally (`copy_ally_stat_stages` capped at 1) and gain $+10\%$ move accuracy. |
| **Plus & Minus Duo** | Party contains `plusle` + `minun` (or `klinklang` + `ampharos` with Plus/Minus) | Only those species | Gain $1.3\times$ Sp. Atk (`multiply_stat(Sp. Atk, 1.3)`) even when the partner is on the bench (`passive` + `check_species`). |
| **Eon Twins** | Party contains `latias` + `latios` | `latias` and `latios` | Psychic and Dragon moves gain $1.15\times$ Base Power (`multiply_base_power('1.15')`). |
| **Cosmic Binary** | Party contains `solrock` + `lunatone` | `solrock` and `lunatone` | Gain $1.25\times$ Defense and Sp. Def (`multiply_stat`) and ignore `Sandstorm` / `Rock` hazard chip (`bypass_hazard('stealth-rock')`). |
| **Swarm Pair** | Party contains `volbeat` + `illumise` | `volbeat` and `illumise` | Bug and Status moves gain $+1$ Priority on the first turn on the field (`check_turns_on_field(== 0)` → `modify_priority(1)`). |
| **Martial Duo** | Party contains `throh` + `sawk` | `throh` and `sawk` | Fighting moves ignore 1 stage of Defense (`ignore_defense_stages`) and gain $+1$ Crit stage (`boost_critical_stage(1)`). |
| **Fossil Revivalists** | $\ge 3$ Fossil Pokémon (`check_species_tag('fossil')`) | Only Fossil Pokémon | Rock-type moves cannot miss (`cannot_miss('Own Moves')` + `check_move_type('rock')`). |
| **Little Cup Nursery** | $\ge 4$ Not-Fully-Evolved (`check_nfe`) Pokémon | Only `nfe` Pokémon | $1.15\times$ Speed (`multiply_stat(Speed, 1.15)`). |

---

## 6. Balance & Maintaining 1:1 Showdown Parity

### Why Raw Stat / Damage Multipliers Break Showdown
In Pokémon Showdown's damage formula, an unconditional $2\times$ STAB or every-turn guaranteed critical hit turns 2HKOs into OHKOs across the board, invalidating defensive archetypes and speed tiers. Similarly, allowing a Medic to use free Potions every turn without spending a Pokémon's action creates unbreakable stall loops.

### Four Guardrails That Preserve 1:1 Parity
1. **Tight Multiplier Ceilings:** Passive damage boosts from classes cap at **$1.15\times\text{–}1.3\times$** (matching official items like *Life Orb* $1.3\times$, *Expert Belt* $1.2\times$, or *Type-Enhancing Items* $1.2\times$) and require a concrete condition (`check_hp_percent(<= 50)`, `check_turns_on_field(== 0)`, `check_move_flag('pulse')`). Ace Trainer's STAB is $1.75\times$ (halfway to *Adaptability*'s $2.0\times$), leaving the *Adaptability* ability meaningful.
2. **Once-Per-Battle / Once-Per-Switch Economy (`once_per`):** High-impact swings (surviving at 1 HP, free Bag item, mid-battle pivot, Bodyguard redirection, Patron invocation) are **once per battle** or **once per switch-in**, mirroring Showdown's Mega Evolution, Z-Move, and Tera budgets.
3. **One Trainer Order Per Round:** A trainer can toggle at most **one** `on_trainer_action` order per round across their active Pokémon. No stacking three trainer powers in one turn.
4. **DM Tuning Dials:**
   - **NPC Boss Parity:** Gym Leaders, Rivals, and Bosses use the exact same `TrainerSkill` slots! A Fire Gym Leader with the *Ace Trainer (Fire)* class immediately feels like a boss without the DM manually inflating Pokémon levels.
   - **Campaign House-Rule Switches (`TARGET.md` Decision 5):** A campaign toggle lets the DM set **Class Rules in PvP / League Matches** to *Full*, *Core Only (Lv 1)*, or *Off (Pure Showdown)*, and edit any class feature's multiplier in the **Trainer Skill Editor** via sparse campaign overrides (`TARGET.md` Decision 1).

---

## 7. Engine Extensions Needed (Minimal List)

The existing [`RuleDictionary.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/engine/rules/RuleDictionary.ts) already covers ~85% of all rules above. Only **7 small, data-driven additions** are required:

1. **Expand `EVENT_OWNERS` for `'skill'`:** Add `'skill'` to `on_hp_drops_below`, `on_stat_drop`, `on_hit_taken`, `on_eat_berry`, `on_flinch`, `on_damage_calculation`, `on_catch_attempt`, and `on_bag_use` in `RuleDictionary.ts` so trainer skills can trigger on any holder/item event.
2. **Rule-Level `once_per?: 'battle' | 'switch' | 'turn'` Field:** Add a standard `once_per` dropdown to every rule in the Rule Builder (`TARGET.md` Part 2.B), automatically tracked on combatant/side state without manual `check_combatant_field` boilerplate.
3. **Event `on_trainer_action`:** Fires when a trainer activates a queued Trainer Order button on the battle panel (resolving at Mega-Evolution order 104 before moves, or in the item bracket).
4. **Condition `check_party_composition`:** Checks the trainer's party roster (`mode: 'type_count' | 'species_set' | 'monotype' | 'all_unique_types' | 'nfe_count' | 'tag_count'`, `type`, `species`, `min_count`).
5. **Action `modify_catch_dc`:** Adds a flat integer or `[trainer.<stat>_mod]` formula to `additionalModifier` in [`catchFormula.ts`](file:///home/kendon/Projects/pokemon-dnd-app/src/utils/catchFormula.ts) on `on_catch_attempt` (positive = easier catch, e.g., $+2$ for Viridian Bug Catcher).
6. **Action `reveal_foe_info`:** Generalizes `frisk_opponents` / `forewarn_reveal` (`what: 'ability' | 'held_item' | 'moveset' | 'queued_move'`, `target: TargetSelector`) to surface scouted info in the battle log and UI badges.
7. **Action `redirect_hit_to_ally`:** Single-target attack redirection with a `damage_multiplier` parameter (e.g., `0.75` for Guardian's *Bodyguard*).

---

## 8. Top 3 Risks & Open Questions for Kendon

1. **Action Economy Scaling in Multi-Trainer Free-Roaming Battles (Risk):**
   In a 4-player-vs-1-boss battle where each player controls 1 Pokémon (4v4 or 4v6), four players each having a *once-per-battle* Trainer Order gives the party **4 trainer powers per battle** against a single NPC trainer.
   - *Question for Kendon:* Should boss NPC trainers get **1 Trainer Order use per 2 player trainers** (Legendary Resistance style), or are once-per-battle player orders balanced by boss encounter design?
2. **Researcher's 6-Move Pool vs. Standard 4-Move UI (Scope/UX Question):**
   The Researcher's *Move Library* (knowing 6 moves, locking in 4 at battle launch, and swapping 1 mid-battle at Lv 30) is deeply iconic for a Wizard conversion, but touches `pokemon.moves` array length expectations (4 slots).
   - *Question for Kendon:* Should we store the 2 extra moves in a separate `prepared_moves: string[]` field on the Pokémon instance so the 4-move battle UI never changes, or would you prefer Researcher to manipulate existing 4-move slots via `copy_last_move` / `call_own_move`?
3. **Respec Rules When Catching / Swapping Team Members (Design Question):**
   Because classes like *Ace Trainer* (chosen type), *Pokémon Ranger* (chosen biome), and *Chosen* (Herald Pokémon) tie into team composition, a player's ideal build may shift if they catch a shiny or change their team mid-campaign.
   - *Question for Kendon:* Can players re-pick their class's sub-choices (chosen Type, Biome, or Herald Pokémon) on a **Full Rest** or **Party Level Milestone**, while keeping the Class itself locked?
