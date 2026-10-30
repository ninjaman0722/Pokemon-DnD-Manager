# Round 2 critique: opus-b

**One engine fact that hits everyone, me included:** a `skill` rule can only use `passive` and the HOLDER events
(`EVENT_OWNERS` in RuleDictionary.ts). `on_hp_drops_below` and `on_stat_drop` are ability/item only.
`on_damage_calculation` is ability/item/status, `on_hit_taken` ability/status, `on_eat_berry` and `on_flinch` ability,
and `on_catch_attempt` and `on_bag_use` item. `on_protect_hit` is status only. Any trainer feature on those events needs
either an EVENT_OWNERS extension or a status that the skill applies. Only gemini-a lists this extension.

## 1. Per proposal

### gemini-a

**Steal:**
- **`once_per: battle | switch | turn`** as one rule field. It's cleaner than my `once:'trainer'`.
- **Expand `EVENT_OWNERS` for `skill`** as extension #1. That's the real cost.
- **The boss-economy question** for 4-v-1 fights.
- **Breeder core** (team-wide Ripen + Gluttony via `berry_effect_multiplier` + `berry_pinch_threshold`). It's
  build-defining, valid as a skill passive and fully at parity.

**Broken:**
- **Cores that are once-per-battle buttons** (Black Belt Ki Strike, Guardian Bodyguard) don't define a build. Nobody
  drafts a team around one +1 priority.
- **Guardian 75** gives `side_stat_multiplier` 1.2 Def and Sp. Def to every ally permanently. That's a team-wide aura
  with no condition, and it's too strong.
- **Medic core** uses `draining_boost` on healing moves. That action is Big Root and boosts drain heals, not Recover.
- **Coordinator core** gates on `user.move_streak == 0`, but no condition reads a VARIABLE (`check_variable` doesn't
  exist). It can't be expressed as written.
- **Black Belt 75** puts `on_protect_hit` on a skill, which is status-only.
- **Scout 75** (`always_critical` on entry against a slower foe) is a crit on every pivot.
- **Origins that touch battle:**
  Lavender's `ignore_type_immunity` (a type-chart change), the Kalos Mega bonus and Sinnoh's hail immunity add a
  second battle layer.
- **Dead under level sync:** Pallet's Rare Candy, Blackthorn's obedience.
- **Size:** 5,500 words of tiers, ASIs, 9 regions and 11 synergies. Kendon already finds this area overwhelming.

### gemini-b

**Steal:**
- **Synergies count distinct species,** and fainting doesn't un-count. No duplicate-Pikachu cheese and no mid-turn
  recounts.
- **A Trainer Power Mode with "Out-of-battle only"** as a third setting.
- **A `source:'class'` tag** on off-learnset moves, so changing class leaves no orphans.

**Broken:**
- **Ace's type is picked at Specialty (Lv 15),** but the Lv 1 core needs it. That's an ordering bug.
- **Ace Lv 30 gives STAB ×2.0.** That's Adaptability for a whole type.
- **Engine claims it doesn't flag** (the extension list doesn't mention them):
  - Wild Child 15/50 and Ace 15 use `on_hp_drops_below`.
  - Breeder 15 uses `on_eat_berry`.
  - Medic 30 uses `on_bag_use`.
  - Black Belt 30 uses `on_protect_hit`.
  - Gym Trainee and Unova use `on_stat_drop`.
  - Ranger uses `catch_rate_modifier` from a skill (it's a Poké Ball action).
- **Button soup.** By level 75, a Medic has Swift Dose ×2 plus Miracle, and a Researcher has Revision, Room and type
  change. Each is its own charge to track.
- **Wild Child core** stacks ×1.3, phaze and flinch immunity at ≤50%, at no cost.
- **Plusle + Minun ×1.3 Sp. Atk with the partner benched** is a free Choice Specs.
- **Origins** repeat gemini-a's battle-layer mistake (Twinleaf, Blackthorn, Lavender).

### opus-a

**Steal:**
- **A shared Call pool** (2, then 3 per battle; one per turn; refilled every battle). It's one pip row instead of N
  per-feature charges, and it brakes Medic and Guardian automatically. This beats my Command, which needed per-feature
  use counts.
- **Black Belt "Empty Hand"** (no held item: ×1.2 contact BP and no flinch). It's expressible today (`check_held_item`
  + `multiply_damage` step Base Power + `block_status`), and it really changes team building.
- **Breeder "Raised Right"** (NFE bonus that works with declining evolution). It defines a build and uses Decision 20
  well.
- **Guardian through `apply_status` → a status carrying `redirect_moves`.** That action exists, so my `intercept_hits`★
  is unnecessary.
- **Coordinator through stacking layers** (`apply_status max_layers` + `check_status_value`). It's expressible today,
  unlike my `variety_streak` variable and gemini-b's.
- **Area traits from a five-item menu**, on encounter locations.
- **Tiers 1/15/30/45/60.** They sit just before evolution levels, and campaigns actually reach 60.

**Broken:**
- **Scout Ambush** (`always_critical` on turn 0) plus Sniper at 60 means ×2.25 on every pivot entry. That's the same
  problem as gemini-a's Scout 75, as a core.
- **Roughneck +2/+2 at 50%** is double Berserk on every team member. Use +1/+1.
- **Ace 45 "No Bad Matchups"** turns resisted hits neutral with `multiply_damage` ×2. That's a type-chart change in
  disguise, which breaks "classes never touch effectiveness".
- **Medic stacks up:** Leftovers for everyone (15), plus Natural Cure for everyone (45), plus the Triage Call. That's a
  stall fortress.
- **Aura Guardian: 4 Calls at level 1 and 2 per turn at 60.** A resource is not a fantasy.

## 2. Where I changed my mind

1. **Event owners.** My Ace Second Wind, Wild Child Frenzy and Discipline, Scout/Guardian `on_damage_calculation` and
   Ranger `on_catch_attempt` aren't skill-legal as written. I'd rewrite them as `on_damage_taken` + `check_hp_percent`
   + once (opus-a's pattern), or as passives. I'd list "open `on_catch_attempt` and `on_stat_drop` to skills" as a
   named extension.
2. **Command → a shared Call pool.** Per-feature uses were my weakest bookkeeping point.
3. **Drop `intercept_hits`★ and `user.variety_streak`★.** Use `redirect_moves` and layered statuses instead.
4. **Breeder core.** My Affection core (a 10% Endure roll and +1 crit at max friendship) is small and luck-based.
   Raised Right is the real build decision. Affection moves to a tier.
5. **Unlock levels.** Mine (1/10/20/35/50/75) put the capstone at a level most campaigns won't reach. I'd take
   1/15/30/45/60.
6. **Keep:** Scout's ×1.25 (not a crit engine), battle-free origins, and NPCs getting classes by default.

## 3. Merged recommendation

**Structure:**
- **Background:** ability scores, 2 skills and an origin feat.
- **Origin:** region + area, out of battle only, with area traits from a menu.
- **Class:** fixed at creation; the only battle identity.
- **Specialty:** 1 of 2.
- **Synergies:** distinct species in the trainer's own party, counted once at launch, applied only to members on the
  field, at most one per Pokémon. Partner Pairs may count across trainers on a side.
- **Calls:** 2 per battle, 3 from level 30. One per trainer per turn, resolving in the switch/item bracket.
- **Rule limits:**
  - one `once_per` field on rules (battle/switch/turn);
  - one class damage multiplier per hit, at most ×1.33;
  - at most one survive-at-1-HP per Pokémon per battle;
  - no type-chart changes.

**Unlocks (party level, DM-editable):**
- 1: core, background and origin.
- 15: Tier I.
- 30: Specialty and the 3rd Call.
- 45: Tier II.
- 60: Capstone.

**The 12 classes:**
1. **Ace Trainer:** Signature Type STAB ×1.75 on that type's Pokémon only. It doesn't stack with Adaptability or
   Monotype.
2. **Wild Child:** Frenzy. On first dropping to ≤50%, +1 Atk and +1 Sp. Atk, can't be forced out, and status moves are
   disabled (`on_damage_taken` + `check_hp_percent`, once → a Frenzied status with `disable_status_moves` and
   `block_forced_switch`).
3. **Black Belt:** Empty Hand. Itemless Pokémon get ×1.2 contact BP and can't flinch.
4. **Scout:** Sneak Attack. ×1.25 against a target that still has to move (`check_will_move`); a Speed-tier and pivot
   team.
5. **Pokémon Ranger:** Hunt (a Call). Mark a foe: ×1.25 against it and ignore its evasion, with the Call refunded on its
   KO. Plus a habitat catch bonus out of battle.
6. **Breeder:** Raised Right. NFE Pokémon get Eviolite-level defences (not stacking with Eviolite) and ×1.2 offences;
   Affection comes at Tier I.
7. **Medic:** Triage (a Call). Use a healing bag item on any party member as a trainer action.
8. **Guardian:** Sworn Shield (a Call). A status with `redirect_moves` and ×0.8 damage taken; it covers other players'
   Pokémon.
9. **Coordinator:** Combo layers. Each non-repeated move adds ×1.05, up to 5 layers; repeating resets it.
10. **Researcher:** Move Library. Keep 6 moves, carry 4, picked after leads are revealed; Revise (a Call) swaps one.
11. **Aura Guardian:** Read Aura (a Call). The DM reveals one foe's queued move before orders lock.
12. **Chosen:** Patron. Mark a Pact Bearer, which gets the patron's DM-editable boon rule set; Channel the patron's
    ability at Tier II.

## 4. Unresolved disagreements for Kendon

1. **Trainer action budget:** a shared pool of 2–3 Calls per battle (opus-a, me now), or a separate once-per-battle
   charge per feature (both Geminis)?
2. **Specialty timing:** at level 15, so the choice comes early (Geminis), or at 30, after the team has formed (opus-a,
   me now)?
3. **Origins in battle:** none, so the class is the only battle identity (opus-a, me), or small battle perks per area
   (Geminis)?
4. **Scout's core:** guaranteed crit on entry (opus-a, gemini-a capstone), or ×1.25 against a target that hasn't moved
   (me, gemini-b)?
5. **Bosses against several players:** a boss gets one extra Call per player trainer, or each side gets one Call per
   turn in total?
6. **Hidden information:** a DM-pressed "Reveal queued move" (Aura Guardian), or no class that reveals what the DM is
   hiding?
7. **Moves outside the learnset** (Chosen, Researcher, Aura Guardian): a tagged class slot that's removed if the class
   changes, or no off-learnset moves at all?
