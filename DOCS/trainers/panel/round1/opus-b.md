# Trainer system: round-1 proposal (opus-b)

My stance: **a class changes which Pokémon you want and how you queue a turn, not the damage maths.** Every lever is
one the games already use (STAB, stages, crit, priority, Parental Bond, Endure, redirection), at game-sized numbers.

## 1. Overall structure

Each part is a homebrew entry carrying rules, in the Trainers tab.

| Part | Picked | Gives | Battle? |
|---|---|---|---|
| **Origin** (region + area) | creation | a region trait and an area trait | no |
| **Background** | creation | ability score bonus, 2 skills, origin feat | the feat may |
| **Class** | creation, locked | core + tier features | yes |
| **Specialty** | party level 20, 1 of 2 | changes the core | yes |
| **Synergies** | automatic | from team composition | only for the members |

**Unlock schedule (party level):**
- **1:** core, origin and background feat.
- **10:** Tier I.
- **20:** Specialty, the only fork.
- **35:** Tier II.
- **50:** a second origin feat.
- **75:** Capstone.

The tree is deliberately thin, so the class stays the big decision. `buildCombatants` attaches only the unlocked
features, so a milestone simply turns more rules on.

**Command, the one new turn concept.** Each trainer gets **one Command per round**. It is a trainer action that
resolves in the switch/item bracket and uses no Pokémon's move. Only class features grant Commands. The app shows their uses
as pips, and that is the only bookkeeping.

## 2. The 12 classes

Each class lists `event` / `condition` / `action` ids. ★ marks a new extension (see §7). "Once" is the existing
per-Pokémon `once` flag; `once:trainer`★ means once per battle for the whole trainer.

**Ace Trainer (Fighter).** *A gym-style devotee of one type.*
- **Core, Type Mastery:** pick a type. Your Pokémon of that type get STAB ×1.75 (`passive` `modify_stab_multiplier`
  + `check_type`). Off-type Pokémon get nothing, so you build the whole team around the type.
- **10, Discipline:** each Mastery Pokémon ignores its first stat drop (`on_stat_drop` + `ignore_stat_drops`, once).
- **20, Specialty:** *Purist*: with 5+ Mastery Pokémon in the party, STAB ×2 (`check_party_count`★). *Dual Ace*: a
  second type at ×1.6.
- **35, Second Wind:** below 50% HP, heal 25% (`on_hp_drops_below` + `heal_percent`, once).
- **75, Champion:** Mastery-type moves get +1 crit stage (`boost_critical_stage` + `check_move_type`).

**Wild Child (Barbarian).** *Raised wild; their Pokémon get scarier when hurt.*
- **Core, Frenzy:** on first dropping below 50% HP, +1 Atk and +1 Sp. Atk (`on_hp_drops_below` + `modify_stat`). While
  below 50%, it can't be forced out (`block_forced_switch` + `check_hp_percent`).
  Bulk and Sitrus timing become your build.
- **10, Thick Hide:** in Frenzy, immune to confusion and flinch (`block_status` + `check_hp_percent`).
- **20, Specialty:** *Berserker*: +2 Atk, but status moves fail in Frenzy (`move_fails` + `check_move_category`).
  *Totem*: +1 Def and +1 Sp. Def instead.
- **35, Relentless:** survive one KO hit at 1 HP (`survive_fatal_hit`, `once:trainer`★).
- **75, Undying Rage:** Relentless works once per Pokémon, and there's no recoil in Frenzy (`recoil_immunity`).

**Black Belt (Monk).** *Teaches Pokémon to strike twice.*
- **Core, Flurry:** contact moves with BP ≤ 60 hit again at 25% power, like Parental Bond (`multi_hit_parental_bond` +
  `check_move_flag` + `check_move_bp`). Under the Magic-Missile rule, the second hit may go to another target.
  Technician, Fake Out and Mach Punch become your build.
- **10, Unarmoured:** a Pokémon holding no item gets +1 Speed on entry (`on_enter_field` + `check_held_item` +
  `modify_stat`).
- **20, Specialty:** *Iron Fist*: punch moves of any BP. *Way of Speed*: each Pokémon's first Flurry move gets +1
  priority (`modify_priority`, once).
- **35, Deflect:** the first contact hit on each Pokémon does half damage (`on_damage_calculation` +
  `multiply_damage`, owner Target, once).
- **75, Perfect Form:** the second hit is at 50% power, with a 20% flinch chance that the table rolls (`check_chance`
  + `apply_status`).

**Scout (Rogue).** *A thief and lookout who punishes slow foes.*
- **Core, Sneak Attack:** ×1.25 damage against a target that still has to move this turn (`on_damage_calculation` +
  `multiply_damage` + `check_will_move`). Speed tiers and Choice Scarf become your plan.
- **10, Slippery:** your Pokémon can always switch out (`can_bypass_trapping`).
- **20, Specialty:** *Thief*: the first contact hit each battle steals an item (`pickpocket_steal`, `once:trainer`★).
  *Assassin*: ×1.4, but only on a Pokémon's first turn out (`check_turns_on_field`).
- **35, Opportunist:** Sneak Attack hits get +1 crit stage and ignore evasion (`boost_critical_stage`,
  `ignore_evasion`).
- **75, Vanish:** a Command, once per battle: one Pokémon switches out before any move.

**Pokémon Ranger (Ranger).** *A field ranger whose power is mostly out of battle.*
- **Core, Favoured Habitat:** pick two Bulbapedia habitats. Catches of Pokémon from them get +3 (`on_catch_attempt` +
  `check_habitat`★ + `catch_rate_modifier`).
- **10, Hunter's Mark:** a Command, once per battle: mark a foe. Your moves against it get ×1.15 and ignore its evasion
  (`on_trainer_command`★ → `apply_status`; then `multiply_damage` + `check_status`).
- **20, Specialty:** *Beast Master*: borrow one calmed wild Pokémon as an ally for the battle (a Battle Setup
  feature). *Tracker*: a third habitat, and the bonus becomes +5.
- **35, Natural Explorer:** no weather chip damage (Overcoat's immunity, gated).
- **75, Calm:** once per session, a wild Pokémon at ≤ 25% HP is caught without a roll (`auto_catch` +
  `check_hp_percent`).

**Breeder (Druid).** *Raises Pokémon so close they fight past their limits.* This is the real Gen 6–7 Affection
mechanic.
- **Core, Affection:** at max friendship, +1 crit stage, and a 10% table roll to Endure a KO at 1 HP (`check_friendship`★
  + `boost_critical_stage`; `survive_fatal_hit` + `check_chance`). Friendship becomes your stat.
- **10, Nurture:** friendship gains are doubled (a flag read by `utils/friendship.ts`).
- **20, Specialty:** *Daycare*: egg moves can be learned at any rest. *Heart Bond*: the Endure chance is 25%.
- **35, Shake It Off:** at max friendship, a 20% roll at turn end cures its status (`on_turn_end` + `check_chance` +
  `cure_status`).
- **75, Hidden Potential:** switch a Pokémon to its hidden ability at a rest (out of battle).

**Medic (Cleric).** *A Pokémon Center nurse in the field.*
- **Core, Field Medic:** using a healing item from the bag is a **Command**, not a Pokémon's action (one per round).
  The item is still spent (`on_trainer_command`★ → `runBagItem`). Stall teams and money become your build.
- **10, Triage:** your healing items heal 50% more (`bag_heal_multiplier`★).
- **20, Specialty:** *Life*: your Revives restore 75%. *Purity*: status-cure items also clear stat drops
  (`restore_lowered_stats`).
- **35, Cleanse:** your Pokémon are cured of status when they switch in (`on_enter_field` + `cure_status`).
- **75, Miracle:** a Command, once per battle: revive a fainted Pokémon to 50% without an item (`revive`).

**Guardian (Paladin).** *Sworn to protect, including other players' Pokémon.*
- **Core, Bodyguard:** a Command, once per round: one of your active Pokémon guards one ally. Single-target hits aimed
  at that ally hit yours instead, at ×0.75 (`intercept_hits`★, the redirect path Lightning Rod uses).
- **10, Aura of Protection:** your allies take ×0.9 from super-effective hits (`multiply_damage` +
  `check_target_is_ally` + `check_move_effectiveness`).
- **20, Specialty:** *Devotion*: your intercepting Pokémon can't be crit. *Vengeance*: after it intercepts, +1 Atk
  (`on_hit_taken` + `modify_stat`).
- **35, Oath:** the interceptor survives one KO at 1 HP (`survive_fatal_hit`, `once:trainer`★).
- **75, Aura of Courage:** Bodyguard covers two allies, and allies are immune to flinch (`block_status`,
  `protects_allies`).

**Coordinator (Bard).** *A Contest star who never repeats a move.*
- **Core, Combo:** each turn a Pokémon uses a move different from its last, its moves gain ×1.1, up to ×1.3. Repeating a
  move resets it (`user.variety_streak`★ in a `multiply_damage` formula).
- **10, Inspiration:** a Command, twice per battle: +1 to a chosen stat of any ally Pokémon (`modify_stat`).
- **20, Specialty:** *Showstopper*: at Combo 2+, status moves get +1 priority (`modify_priority`). *Heckler*:
  Inspiration may give a foe −1 instead.
- **35, Countercharm:** your allies are immune to infatuation and taunt-type statuses (`block_status`).
- **75, Grand Finale:** at max Combo, moves can't miss (`set_accuracy`).

**Researcher (Wizard).** *A professor's aide with a spellbook of moves.*
- **Core, Move Library:** each of your Pokémon keeps up to 6 known moves and carries 4, picked at battle launch
  (Battle Setup only).
- **10, Field Study:** on entry, reveal the foes' items and their strongest move (`on_enter_field` +
  `frisk_opponents` + `forewarn_reveal`).
- **20, Specialty:** *Evoker*: one Library move may come from the tutor or egg list. *Abjurer*: +1 Sp. Def on entry.
- **35, Prepared Swap:** a Command, once per battle: swap a carried move for a Library move (`swap_move`★).
- **75, Arcane Recovery:** a Command, once per battle: restore 10 PP to one move of each active Pokémon (`restore_pp`).

**Aura Guardian (Sorcerer).** *Born sensing aura.*
- **Core, Read Aura:** once per round, before you lock in orders, the DM reveals one foe's chosen move. A "Reveal"
  button on the queued action needs no engine change.
- **10, Aura Sight:** your Pokémon ignore evasion (`ignore_evasion`).
- **20, Specialty:** *Aura Sphere*: once per battle, any of your Pokémon may use Aura Sphere (`call_own_move`).
  *Mind's Eye*: the reveal includes the target.
- **35, Counter-Stance:** against a revealed foe, +1 priority (`modify_priority` + `check_status` on a "read"
  volatile).
- **75, Total Sight:** reveal every foe's move.

**Chosen (Warlock).** *Bound to a Legendary patron.* Patrons are data entries; six ship, and DMs write more.
- **Core, Pact Bearer:** one Pokémon, marked at Battle Setup, gets STAB on the patron's type (`force_stab` + `check_move_type` +
  `check_combatant_field`).
- **10, Boon:** the patron's one-rule passive (Ho-Oh: burn immunity; Giratina: can always switch).
- **20, Specialty:** *Blade*: patron-type moves get +1 crit stage. *Tome*: learn one patron-type move outside the
  learnset.
- **35, Invocation:** once per battle, the Bearer takes the patron's ability (`set_ability`, once).
- **75, The Call:** once per campaign, the patron intervenes (DM narrative plus a DM-written rule). A second Bearer.

## 3. Origins

A **region** gives one trait, and an **area** gives one more. Both are out of battle (catch, field, shop or
friendship), because the class carries the battle identity. The kinds are `origin_region`, and `origin_area` with a
`region_id`. DMs add areas or whole regions. Catch traits are `on_catch_attempt` rules, like balls.

**Kanto: Classic Grounding.** One extra skill proficiency.
- *Pallet Town*: Pokédex at start.
- *Viridian Forest*: +2 to catch Bug types.
- *Cerulean Cape*: +2 to catch Water types, and you swim without checks.
- *Lavender Town*: never frightened by Ghosts; advantage on Wis checks in haunted places.

**Johto: Tradition.** Advantage on lore checks about legends.
- *Ecruteak*: the Eevee line starts at +1 friendship tier.
- *Blackthorn*: Dragon types never disobey.
- *Azalea*: crafts Apricorn balls at a rest.
- *Olivine*: sailing checks with advantage.

**Alola: Island Trials.** Kahunas respect you, and Alolan forms start at +1 friendship tier.
- *Melemele*: +2 to catch Fighting types.
- *Akala*: a rest at the hot springs also cures status.
- *Ula'ula*: climbs without checks.
- *Poni*: recognises Ultra Beasts on sight.

## 4. Backgrounds and origin feats

The four SRD 5.2.1 backgrounds are converted, plus two Pokémon-native ones. Each also grants two skills.

| Background | Scores | Origin feat |
|---|---|---|
| Shrine Keeper (Acolyte) | Int Wis Cha | **Move Tutor's Pupil** (Magic Initiate): one Pokémon learns one tutor move it couldn't |
| Ex-Grunt (Criminal) | Dex Con Int | **Lookout** (Alert): your Pokémon win speed ties without a roll |
| Lab Assistant (Sage) | Con Int Wis | **Skilled**: three proficiencies |
| League Guard (Soldier) | Str Dex Con | **Hard Hitter** (Savage Attacker): once per battle, the table rolls damage twice and keeps the higher |
| Breeder's Kid | Wis Cha Con | **Gentle Hands**: +1 on friendship gains |
| Contest Kid | Cha Dex Wis | **Stage Presence**: once per battle, one status move gets +1 priority |

## 5. Party synergies

**Counting:** over the trainer's **six-Pokémon party at battle launch**; the box doesn't count. A synergy applies to the
matching Pokémon **while they're on the field**, and pairs need both on the field. **Each Pokémon gets at most one
synergy:** the first that matches in this list.

1. **Bond Pair** (Plusle+Minun, Latias+Latios, Volbeat+Illumise, Solrock+Lunatone, Throh+Sawk). Each gets +1 to its
   higher attacking stat on entry. When one faints, the other gets +1 Speed (`on_ally_faint` + `check_species`).
2. **Eeveelution Set** (4+ different Eeveelutions). Each gets +1 to its highest stat on entry (`boost_highest_stat`).
3. **Legendary Trio** (2+ of the Birds, Beasts, Regis, Lake guardians or Tapus). Their moves of their own type get
   ×1.1.
4. **Type Trio** (3+ sharing a type). Those Pokémon's moves of that type get ×1.1, or ×1.15 at 5+.

All use `check_party_count`★. Synergies are a homebrew kind, so DMs add more.

## 6. Balance

**Hard limits:**
- One class damage multiplier per hit, ≤ ×1.33 (the size of Life Orb).
- One guaranteed survival per Pokémon per battle.
- Class priority is only ever +1, and always gated.
- Classes never touch type effectiveness or the turn order formula.
- No recharging resource pools.

**Watch:** Ace Purist (Adaptability for six), Medic (a free heal every round; money is the brake), and Aura
Guardian's capstone (perfect information).

**The main lever: NPCs get classes too.** A Gym Leader is an Ace Trainer. That costs the DM one dropdown.

**DM settings (per campaign):**
- **Class power:** Off, Tabletop only (no battle rules) or Full (default).
- **Tier levels:** editable.
- **Sparse overrides of class features:** the TARGET Decision 1 path, e.g. Purist at ×1.75.
- **Synergies:** on or off, per entry.
- **Who picks a class:** the player (default) or the DM.

firestore.rules can enforce DM-only picking and a write-once class, but not Command legality.

## 7. Engine extensions (complete list)

1. **Trainer feature ids** (`class_id`, `specialty_id`, `origin_area_id`, `background_id`, `feat_ids`) replace the
   name-keyed `active_perks`. `buildCombatants` collects only the unlocked features: TARGET B2's trainer aura.
2. **`once: 'trainer'`**: once per battle per trainer, with the counter on the session.
3. **`on_trainer_command` + a `COMMAND` queued action:** the bag/switch bracket, one per trainer per round, with uses
   per battle. It goes in `queued_actions`, so no rules change is needed.
4. **`check_party_count`:** type / species ids / tag; min; scope party|field.
5. **`check_friendship`.**
6. **`check_habitat`:** on catch attempts, over `habitatsOf`.
7. **`intercept_hits`:** a volatile that redirects single-target hits from an ally, with a multiplier.
8. **`swap_move`.**
9. **`user.variety_streak`:** a variable.
10. **`bag_heal_multiplier`.**

Out-of-battle flags are feature fields read by `utils/`. Each new id gets a RuleDictionary entry and a parity test.

## 8. Top 3 risks and questions for Kendon

1. **Command: yes or no?** Five classes use it, and Medic and Guardian are built on it. It is the biggest change. My recommendation: yes, one per trainer per round.
2. **Information classes rely on DM honesty.** Read Aura and Field Study reveal what the DM controls. Is a DM-pressed
   "Reveal" button acceptable? My recommendation: yes; it is the most tabletop-feeling class.
3. **Do NPCs get classes by default?** The numbers only balance if they do. My recommendation: yes, with Class power as
   the safety valve.

---

Includes ideas adapted from the System Reference Document 5.2.1 by Wizards of the Coast LLC, under CC-BY-4.0.
