# Trainer system proposal: panellist opus-a (round 1)

## 0. Thesis

The **class** is the trainer's only battle identity. Origin and background are about who the trainer is at the table (roleplay, catching, friendship) and never touch damage. Synergies are a separate team-building layer that is always on. Every class has one **core** mechanic that changes which Pokémon you bring and how you play them. Small flat bonuses are avoided.

I add **one** new shared resource to the engine: **Calls**. A Call is a trainer action. The app counts Calls as pips, so there is no paper tracking. Five classes spend them; the rest are fully passive.

---

## 1. Overall structure

| Layer | When it's picked | What it touches | Engine carrier |
|---|---|---|---|
| Background | Creation | Ability scores (+2/+1 or +1/+1/+1), 2 skills, 1 origin feat | rule carrier (skill-shaped) |
| Origin (region + area) | Creation | Roleplay, catching, friendship, field skills. **No battle maths.** | rule carrier, catch hook only |
| Class | Creation, fixed | Battle identity: core + tiers | trainer skill rules (holder-scoped to the trainer's own Pokémon, as `active_perks` are today) |
| Specialty | Party level 30, one of 2 per class | Bends the core | trainer skill rules |
| Synergies | Automatic | Only the matching Pokémon | house-rule carrier (Decision 5) |

**Unlocks by party level:**

| Party level | Unlock |
|---|---|
| 1 | Core mechanic, 2 Calls per battle |
| 15 | Tier I feature |
| 30 | Specialty choice, 3rd Call |
| 45 | Tier II feature |
| 60 | Capstone |

Why these levels:
- 15 and 30 sit just before the common evolution points (16 and 36).
- 60 is a capstone that a long campaign actually reaches. Levels 61–100 give no new power, so very high levels don't snowball.
- The DM can change these levels per campaign.

The app derives the trainer's active skills from class + party level, so nothing is tracked by hand.

**How Calls work:**
- A trainer declares at most **one Call per turn**, alongside their Pokémon's moves.
- A Call doesn't use any Pokémon's action.
- It resolves in the switch/item bracket, before moves.
- Calls refill every battle. Nothing carries between battles, so nothing has to be tracked across sessions.

**Ability scores:** no class reads them in battle. The campaign toggle (catching, friendship, obedience) stays outside battle, as Kendon leaned.

---

## 2. The 12 classes

Notation: **E** = event, **C** = condition, **A** = action. ⚑ marks a new extension (listed in §7). "Once" means the existing `rule.once` flag (once per battle, per combatant).

### Ace Trainer (Fighter): *the gym-leader track; you live and die by one type*
- **Core: Signature Type.** Pick a type. Your Pokémon of that type get a STAB multiplier of **1.75**. Pokémon that already have Adaptability get nothing extra. All your other Pokémon get nothing.
  - E `passive` · C `check_type`(self), `check_ability`(not Adaptability) · A `modify_stab_multiplier`.
- **15, Home Field (Call):** set the weather or terrain tied to your type for 5 turns (Fire → sun, Water → rain, Rock → sand, Ice → snow, Electric/Grass/Psychic/Fairy → that terrain). Other types get Tailwind instead.
  - E ⚑`on_trainer_action` · A `set_weather` / `set_terrain` / `set_side_condition`.
- **45, No Bad Matchups:** Signature-type moves from Signature-type Pokémon treat "not very effective" as neutral.
  - C `check_type_effectiveness`(Not Very Effective) · A `multiply_damage` ×2.
- **60:** a second Signature Type.

### Roughneck (Barbarian): *raised rough; their Pokémon get stronger the more they're hurt*
- **Core: Frenzy.** The first time each of your Pokémon drops to 50% HP or below, it gains +2 Attack and +2 Sp. Atk and becomes *Frenzied*. Frenzied Pokémon can't use status moves until they switch out.
  - E `on_damage_taken` (once) · C `check_hp_percent` · A `modify_stat`, `apply_status`(homebrew "Frenzied", whose status rule is `disable_status_moves`).
- **15:** Frenzied Pokémon ignore burn's Attack cut and can't be confused.
  - A `ignore_status_effect`, `block_status`.
- **45:** A Frenzied Pokémon heals 25% when it KOs a foe.
  - E `on_foe_ko` · C `check_status` · A `heal_percent`.
- **60:** Frenzied Pokémon's contact moves go through Protect, and they can't be forced out.
  - A `contact_ignores_protect`, `block_forced_switch`.

### Black Belt (Monk): *the empty hand: discipline instead of gear*
- **Core: Empty Hand.** Your Pokémon that hold **no item** get ×1.2 power on contact moves and can't flinch. Giving up held items is the build decision.
  - E `passive` · C `check_held_item`(No Item), `check_move_flag`(contact) · A `multiply_damage`(Base Power), `block_status`(flinch).
- **15, Flurry:** itemless Pokémon's multi-hit moves always hit the maximum number of times. This combines with the Magic-Missile hit split.
  - A `multi_hit_max`.
- **45:** itemless Pokémon's contact moves ignore Defense stages.
  - A `ignore_defense_stages`.
- **60, Stunning Strike:** each Pokémon, once per battle: a contact hit on a foe that hasn't moved yet makes it flinch.
  - E `on_attack_hit` (once) · C `check_will_move`(target) · A `apply_status`(flinch).

### Scout (Rogue): *hit and run*
- **Core: Ambush.** On its first turn on the field, each of your Pokémon's damaging moves are critical hits. This rewards U-turn, Volt Switch, Flip Turn and Teleport teams.
  - E `passive` · C `check_turns_on_field`(= 0) · A `always_critical`.
- **15, Slip Away:** your Pokémon can always switch out and ignore entry hazards.
  - A `can_bypass_trapping`, `bypass_hazard`.
- **45:** an Ambush hit steals the target's item if the attacker holds none.
  - E `on_attack_hit` · A `pickpocket_steal`.
- **60:** your critical hits deal ×1.5 (Sniper).
  - C `check_critical` · A `multiply_damage`.

### Pokémon Ranger (Ranger): *tracker and field expert*
- **Core: Hunt (Call).** Mark one foe as *Hunted* until it faints. Your Pokémon deal ×1.25 to it and ignore its evasion. When the Hunted foe faints, you get the Call back.
  - E ⚑`on_trainer_action` · A `apply_status`("Hunted").
  - Your skill rule: C `check_status`(target, Hunted) · A `multiply_damage`, `ignore_evasion`.
  - Refund: E `on_foe_ko` · A ⚑`gain_call`.
- **15, Favoured Ground:** pick a habitat. Catch DC −3 there, and you spot hidden Pokémon without a check (non-battle).
  - A ⚑`catch_dc_modifier`.
- **45:** your Pokémon ignore hazards and sand/hail damage.
  - A `bypass_hazard`, `immunity`.
- **60:** the Hunted foe can't switch out.
  - Status rule: `prevents_switch`.

### Breeder (Druid): *raised from the egg; the little ones are the strong ones*
- **Core: Raised Right.** Your Pokémon that can still evolve get ×1.5 Defense and Sp. Def and ×1.2 Attack and Sp. Atk. This doesn't stack with Eviolite. It works with Decision 20's "decline evolution": a level-50 Pikachu is a real build.
  - E `passive` · C `check_nfe`, `check_held_item`(not Eviolite) · A `multiply_stat`.
- **15, Bond:** a Pokémon at max friendship survives one KO at 1 HP per battle.
  - C ⚑`check_friendship` · A `survive_fatal_hit`(consume false, once).
- **45:** once per battle, a bonded Pokémon cures its major status at turn end.
  - E `on_turn_end` (once) · A `cure_status`.
- **60:** unevolved Pokémon also get +1 to their highest stat on entry, once per battle. Hidden abilities become teachable (data).
  - A `boost_highest_stat`.

### Medic (Cleric): *keeps the team standing*
- **Core: Triage (Call).** Use a healing or cure bag item on any of your Pokémon, including benched ones, without spending a Pokémon's turn. The item is still used up.
  - E ⚑`on_trainer_action` · A ⚑`use_bag_item`(tag filter: healing).
- **15, Field Dressing:** your Pokémon heal 1/16 at turn end.
  - E `on_turn_end` · A `restore_hp`.
- **45:** your Pokémon cure their major status when they switch out.
  - E `on_switch_out` · A `cure_status`.
- **60, Mass Cure (Call, once):** cure all statuses on your whole party and heal everyone 25%.
  - A `cure_status` / `heal_percent` on target `ally_party`.

### Guardian (Paladin): *the shield of the whole table*
- **Core: Sworn Shield (Call, cost 0 on turn 1, otherwise 1).** One of your Pokémon becomes the Shield. It draws foes' single-target moves, **including moves aimed at other players' Pokémon**, and takes ×0.8 damage from them.
  - A `apply_status`("Sworn Shield", whose status rules are `redirect_moves` and `multiply_damage` 0.8 with owner Target).
- **15:** the Shield takes ×0.75 from super-effective hits.
  - C `check_type_effectiveness` · A `multiply_damage`.
- **45:** when the Shield enters, Safeguard goes up on its side, once per battle.
  - E `on_enter_field` · A `set_side_condition`.
- **60:** the Shield survives one KO at 1 HP.
  - A `survive_fatal_hit`(once).

### Coordinator (Bard): *the performer; never repeat yourself*
- **Core: Combo.** Each move a Pokémon uses that differs from its previous move adds a Combo layer, up to 5. Each layer gives ×1.05 damage. Repeating a move resets the Combo. This punishes Choice items and one-move spam.
  - E `on_using_move` · C ⚑`check_variable`(`user.move_streak` = 0) · A `apply_status`("Combo", `max_layers` 5) or `cure_status`.
  - Damage: five `passive` rules gated by `check_status_value`.
- **15:** sound and dance moves ×1.3.
  - C `check_move_flag` · A `multiply_damage`.
- **45:** at 3 or more layers, status moves get +1 priority.
  - A `modify_priority`.
- **60, Finale:** reaching 5 layers gives every allied Pokémon on the field (any trainer's) +1 to its highest stat, then the Combo resets.
  - A `boost_highest_stat`(`other_allies`).

### Researcher (Wizard): *prepared, not powerful*
- **Core: Move Library.** Each of your Pokémon keeps 6 battle-ready moves and picks 4 at battle launch, after leads are revealed.
  - ⚑ instance field `library_move_ids` plus a pick step. No rule needed.
- **15, Analyse:** when your Pokémon enters, it reveals the foes' items and strongest move.
  - E `on_enter_field` · A `frisk_opponents`, `forewarn_reveal`.
- **45, Revise (Call):** one Pokémon swaps one of its moves for a Library move.
  - A ⚑`swap_known_move`.
- **60:** super-effective moves ×1.2 (Expert Belt built in; doesn't stack with the item).
  - C `check_type_effectiveness` · A `multiply_damage`.

### Aura Guardian (Sorcerer): *innate power, spent on the fly*
- **Core: Aura Surge.** +2 Calls (4 at level 1). The Aura Calls each apply a 1-turn status to one of your Pokémon:
  - **Quicken:** +1 priority. A `modify_priority`.
  - **Focus:** can't miss, +1 crit stage. A `cannot_miss`, `boost_critical_stage`.
  - **Ward:** takes ×0.5 damage. A `multiply_damage`, owner Target.
  - Each is `apply_status` with `duration` 1.
- **15:** foes' strongest move is revealed when your Pokémon enters.
  - A `forewarn_reveal`.
- **45, Resonance:** you get a Call back whenever one of your Pokémon faints.
  - E `on_ally_faint` · A ⚑`gain_call`.
- **60:** 2 Calls per turn.
  - ⚑ `calls_per_turn`.

### Chosen (Warlock): *pact with a legend: power with a price*
- **Core: Patron.** Pick a Legendary. Its **Boon** is one DM-editable rule set that applies to your Pokémon of the patron's types. Its **Obligation** is a roleplay hook the DM uses. Templates:
  - **Ho-Oh:** once per battle, revive a fainted party member at 50% (Call). A `revive_party_member`.
  - **Lugia:** ×0.75 from super-effective hits. A `multiply_damage`.
  - **Darkrai:** sleeping foes lose 1/8 each turn. E `on_turn_end` · A `deal_damage`(`only_if_status` sleep).
  - **Groudon:** sun for 5 turns (Call). A `set_weather`.
- **15:** one Pokémon learns a lesser move from the patron's list (data).
- **45, Channel (Call):** one of your Pokémon gains the patron's ability until it switches out.
  - A `set_ability`.
- **60, Avatar:** the Boon applies to all your Pokémon, not only the patron's types.

**Specialties** (party level 30) are two per class, each one rule that changes the core. Examples:
- *Gym Leader* (Ace): Home Field lasts 8 turns.
- *Glass Cannon* (Roughneck): Frenzy triggers at 75% HP, but Frenzied Pokémon take ×1.1 damage.

The full list of 24 comes after round 2.

---

## 3. Origins

**How they're built:** a region has one **Region trait**, and each area has one **Area trait**. Area traits are picked from a short menu, so DMs can write their own in a minute:
- **Native Catch:** catch DC −2 against one type or species tag.
- **Kin:** Pokémon of one type start at +1 friendship tier when caught.
- **Field Knack:** one field skill without a check.
- **Starting Kit:** one item.
- **Lore:** advantage on one kind of check.

Areas reuse encounter **locations** (Decision 24), so an origin can point at a real map place. Under level sync, "starts with a Rare Candy" and "Dragons obey regardless of level" do nothing, so I replace them.

**Kanto**, Region trait *Classic Grounding*: one extra skill proficiency.

| Area | Trait |
|---|---|
| Pallet Town | *Professor's Neighbour*: Starting Kit (Pokédex). Once per story arc, ask the Professor one question and the DM answers truthfully. |
| Viridian Forest | *Bug Catcher*: Native Catch (Bug). |
| Cerulean City | *Water Kid*: Native Catch (Water). |
| Lavender Town | *Spirit-Touched*: Lore (haunted places). Ghost types are Kin. |
| Cinnabar Island | *Lab Ash*: Starting Kit (one fossil; revival allowed). |

**Johto**, Region trait *Tradition*: advantage on checks about legends and old customs.

| Area | Trait |
|---|---|
| Blackthorn City | *Dragon Clan*: Dragon types are Kin. |
| Azalea Town | *Apricorn Craft*: on a Rest, craft one Apricorn ball. |
| Ecruteak City | *Burned Tower*: Lore (roaming legendaries). Native Catch (Ghost). |
| Olivine City | *Harbour Hand*: Field Knack (sailing). |

**Alola**, Region trait *Island Trials*: Alolan forms are Kin.

| Area | Trait |
|---|---|
| Iki Town | *Festival Dancer*: Lore (performance). |
| Konikoni City | *Market Kid*: shop prices −10% (Shop mode only). |
| Seafolk Village | *Seafolk*: Field Knack (surfing). Native Catch (Water). |
| Aether Paradise | *Foundation Kid*: Native Catch (tag `ultrabeast`). |

DMs add regions and areas in the same homebrew shell. A region can be created straight from an encounter-region template.

---

## 4. Backgrounds and origin feats

Backgrounds follow the SRD 5.2.1 shape: three abilities, two skills and one origin feat. The first four convert SRD backgrounds; the last five are originals.

| Background (SRD source) | Abilities | Skills | Origin feat |
|---|---|---|---|
| Shrine Keeper (Acolyte) | Int, Wis, Cha | Insight, Legends | Tutored (Support) |
| Ex-Grunt (Criminal) | Dex, Con, Int | Sleight of Hand, Stealth | Quick Draw |
| Lab Assistant (Sage) | Con, Int, Wis | Pokémon Lore, History | Field Researcher |
| Veteran (Soldier) | Str, Dex, Con | Athletics, Intimidation | Hard Hitter |
| Breeder's Kid | Con, Wis, Cha | Animal Handling, Medicine | Whisperer |
| Gym Trainee | Str, Con, Cha | Athletics, Performance | Hard Hitter |
| Fisher | Str, Dex, Wis | Survival, Nature | Quick Draw |
| Contest Kid | Dex, Int, Cha | Performance, Persuasion | Skilled |
| Wild Child | Str, Dex, Wis | Survival, Perception | Whisperer |

**Origin feats**, converted from the SRD's four (Alert, Magic Initiate, Savage Attacker, Skilled) plus one original:
- **Quick Draw** (Alert): you win speed-tie rolls for your Pokémon; the tie prompt is skipped.
- **Tutored** (Magic Initiate, Cleric list): one Pokémon learns one move from a short tutor list outside its learnset. You can swap it on a Full rest.
- **Field Researcher** (Magic Initiate, Wizard list): your Pokémon reveal foes' items when they enter (`frisk_opponents`).
- **Hard Hitter** (Savage Attacker): once per battle, one hit uses the top damage roll.
- **Skilled:** three skill or tool proficiencies.
- **Whisperer** (original): newly caught Pokémon start at +1 friendship tier.

---

## 5. Party synergies

**How they're counted:**
- Count the team the trainer brings into this battle (up to 6, benched included), **once, at battle start**. Fainting doesn't un-count anything, so there's no recounting.
- **Applies only to matching Pokémon while they're on the field.**
- A Pokémon gets at most one type synergy (the best one) and one species synergy.

| Synergy | Count | Effect on the matching Pokémon |
|---|---|---|
| **Type Trio** | 3+ of type T (either of a dual type's types) | Their T-type moves get ×1.1 power |
| **Monotype** | All 6 share T | Replaces Trio: ×1.2 power |
| **Eeveelution Court** | 3+ different Eeveelutions | +1 to highest stat on first entry |
| Full Court | 6 different Eeveelutions | Also ×1.1 on STAB moves |
| **Starter Triangle** | A Grass, Fire and Water starter-line Pokémon | ×1.2 on STAB at 50% HP or below |
| **Partner Pair** | Both of a pair on the same side's field (**any trainer**) | Each gets +1 Speed when the pair forms (once). When one faints, the other gets +1 Attack and +1 Sp. Atk |

Partner Pair list: Plusle/Minun, Latias/Latios, Volbeat/Illumise, Solrock/Lunatone, Throh/Sawk, Hitmonlee/Hitmonchan, Nidoking/Nidoqueen.

**Engine:**
- Each synergy is a house-rule entry: E `passive` / `on_enter_field` / `on_ally_faint` · C ⚑`check_party_count`, `check_type`, `check_species`.
- Starter Triangle uses `check_species_tag`("starter"); official starters need that tag added as data.

---

## 6. Balance

**What keeps 1:1-parity battles intact:**
1. **No new damage maths.** Every class effect goes through the existing PS steps (`multiply_damage` with a step, `modify_stab_multiplier`, `multiply_stat`). It's like an extra ability layer, and the base engine stays at parity.
2. **Symmetry.** NPC trainers can have classes too. Brock is an Ace Trainer (Rock) with the DM's Calls. Bosses play by player rules.
3. **Hard caps:**
   - one Call per trainer per turn;
   - no class gives a Pokémon an extra move;
   - from all trainer sources combined, at most one survive-at-1-HP per Pokémon per battle;
   - an always-on damage edge is about one held item (×1.2–1.3) and applies to only part of the team.

**Too strong right now (watch in playtest):**
- **Ace + Monotype:** 1.75 STAB × 1.2 is about 2.1 effective STAB. Fallback: Monotype doesn't stack with Signature Type.
- **Guardian in one-boss fights:** a permanent Follow Me. That's why the Shield takes ×0.8, not ×0.5, and moving it costs a Call.
- **Scout + pivots:** a crit every switch-in. Ambush covers one turn only.
- **Medic in 1v1:** Triage is limited by Calls (3–4 a battle).
- **Breeder:** the stat edge is big, but unevolved base stats pay for it.

**How a DM tunes it:**
- Campaign setting *Class power*: Off / Core only / Full.
- *Calls per battle* (default 2/3).
- *Tier levels* (default 1/15/30/45/60).
- Every class is homebrew data, so partial overrides (Decision 1) change one number without forking.
- Per-class bans use the existing policy.

---

## 7. Engine extensions (smallest set)

| # | Kind | Id | Used by |
|---|---|---|---|
| 1 | Event | `on_trainer_action`, plus a Call budget on skill rules (`use_kind: 'call'`, `cost`; trainer `calls_per_battle`, `calls_per_turn`) | Ace, Ranger, Medic, Guardian, Researcher, Aura, Chosen |
| 2 | Action | `gain_call` | Ranger, Aura |
| 3 | Condition | `check_party_count` {scope: team at start / side on field; filter: type (or "self's type"), species list, tag; distinct; operator; count} | All synergies |
| 4 | Condition | `check_friendship` (instance friendship compared to a number) | Breeder |
| 5 | Condition | `check_variable` (any VARIABLES token compared to a number) | Coordinator; generally useful |
| 6 | Action | `use_bag_item` (filter by item tag; runs that item's `on_bag_use` rules) | Medic |
| 7 | Action + data | `swap_known_move`, instance `library_move_ids` | Researcher |
| 8 | Action | `catch_dc_modifier`, with `on_catch_attempt` opened to trainer / origin rules | Ranger, origins |

Data only, no engine work: class, origin, background and synergy entries share the skill rule shape; synergies ride the house-rule carrier.

---

## 8. Top 3 risks and open questions for Kendon

1. **Calls are a new layer of trainer action.**
   - Risk: this is the biggest build cost (UI pips, the turn bracket, NPC Calls in the DM view).
   - Question: is a trainer action that doesn't use a Pokémon's turn acceptable? If not, 7 classes need redesigning as passives, and they get flatter.
2. **Tier levels and how long campaigns run.**
   - Risk: if most campaigns end around level 40, capstones are never seen.
   - Question: what is the typical start and end party level? Should the default tiers squeeze down (1/10/20/30/40)?
3. **Who counts as the "party" for synergies.**
   - My default: type synergies count each trainer's own team; Partner Pairs count across the whole player side, which makes co-op pairs between players possible.
   - Question: is that right? And is a build that deliberately declines evolution (the Breeder core) something you want to encourage?

---

*Includes material adapted from the System Reference Document 5.2.1 by Wizards of the Coast LLC, CC-BY-4.0.*
