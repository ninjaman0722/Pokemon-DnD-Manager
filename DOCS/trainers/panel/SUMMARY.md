# Trainer-system design panel: summary

**Panel (2026-10-30):** gemini-a and gemini-b (Gemini 4 Argon, high, via Antigravity), opus-a (Claude Opus 5.5 via
Antigravity), opus-b (Claude Opus 5.5 via Hermes).
- **Round 1:** four independent proposals, in `round1/`.
- **Round 2:** each panellist critiqued the other three, in `round2/`.
- **Brief:** `BRIEF.md` and `ROUND2.md`.

This is input for Kendon, not a decision. Nothing is built.

## 1. What all four converged on

These are safe to adopt.

1. **The class is the trainer's only battle identity.**
   - Origin and background never touch battle maths. They cover catching, friendship, rests, field skills and lore.
   - All four started differently: both Geminis put battle perks on origins, then dropped them in round 2. The reason
     is that battle effects on origins make hometowns a min-max choice instead of a roleplay one.
2. **Everything is one kind of thing:** origin, background, class tier, specialty and synergy are all trainer-skill
   entries carrying ordinary rules, just like homebrew abilities. No separate class engine.
3. **One trainer Command per round.** It's a trainer action, resolved in the switch/item bracket, that uses no
   Pokémon's move. A few classes are built on it (Medic, Guardian, Aura Guardian, Ranger).
4. **Hard ceilings, to protect game parity:**
   - at most one class damage multiplier per hit, ×1.33 at most (the Ace's STAB is the one exception);
   - +1 priority at most, always gated;
   - one guaranteed survival per Pokémon per battle;
   - classes never change the type chart.
5. **Synergies:**
   - counted once at battle launch, over **distinct species** (no "three Pikachu" cheese);
   - applied only to the matching Pokémon while they're on the field;
   - at most one type synergy plus one pair synergy per Pokémon.
6. **Origins:** region + area, with area traits built from a small menu of templates (native catch bonus, kin,
   field knack, starting kit, lore) and linked to encounter locations.
   - Two dead ideas from the current draft must go: Pallet's Rare Candy and Blackthorn's obedience. Both do nothing
     under party-level sync.
7. **NPCs get classes too.**
8. **Old draft features they all called broken:**
   - a guaranteed crit on entry (with pivot moves, that means a crit on every switch);
   - "resisted hits count as neutral";
   - STAB ×2 for a whole type.

## 2. The merged class list

This is the panel's best combined version, one line each. Where the panel still disagreed, it's marked ⚖ and listed
in §4.

| # | Class (D&D) | Core mechanic | Notes |
|---|---|---|---|
| 1 | **Ace Trainer** (Fighter) | **Signature Type:** pick a type; your Pokémon of that type get STAB ×1.75 (doesn't stack with Adaptability) | All four agree. The Geminis add ×1.15 on that type's coverage moves for off-type teammates |
| 2 | **Wild Child** (Barbarian) | **Frenzy:** the first time a Pokémon drops to 50% HP or below, +1 Atk and +1 SpA. While below half it can't be forced out, but it can't use status moves (Rage) | All four agree. Uses the existing Assault Vest–style lock |
| 3 | **Black Belt** (Monk) | **Flurry:** contact moves of 60 BP or less hit a second time at 25% (Parental Bond), and the hits can be split across targets (Magic Missile) | All four agree. Called "the cleanest mechanic on the panel". Itemless "Empty Hand" (×1.2 contact) becomes a tier or specialty |
| 4 | **Scout** (Rogue) | **Sneak Attack:** ×1.25 against a target that hasn't moved yet this turn | ⚖ every turn, or only a Pokémon's first turn on the field (+1 crit stage) |
| 5 | **Pokémon Ranger** (Ranger) | **Fieldcraft and Quarry:** weather and terrain they set last 8 turns; mark a foe (Command) for ×1.2 from your side, ignoring its evasion; catch bonus in a favoured habitat | Must have a battle effect at level 1, not only catching |
| 6 | **Breeder** (Druid) | ⚖ see §4: unevolved Pokémon get bulk, OR berry mastery, OR Affection | The biggest split |
| 7 | **Medic** (Cleric) | **Triage (Command):** use a healing bag item on any of your Pokémon, benched ones included, without spending a move | ⚖ how often: every round, or capped per battle |
| 8 | **Guardian** (Paladin) | **Bodyguard (Command):** for one turn, one Pokémon draws foes' single-target moves aimed at any ally, other players' included, at ×0.75–0.8 | Uses the existing `redirect_moves` (Follow Me), so no new action is needed |
| 9 | **Coordinator** (Bard) | **Combo:** each turn a Pokémon uses a different move than last turn, +10% (cap 3 steps); repeating resets | Needs a small engine addition (§3) |
| 10 | **Researcher** (Wizard) | **Move Library:** each Pokémon keeps 6 legal moves and picks 4 per battle after leads are shown | Moves stay within the learnset |
| 11 | **Aura Guardian** (Sorcerer) | **Read Aura (Command):** the DM reveals one foe's queued move and target before you lock in | "The most tabletop-feeling idea." The Geminis add ×1.25 on pulse moves |
| 12 | **Chosen** (Warlock) | **Patron:** bond with a Legendary; one marked "Herald" Pokémon gets STAB on the patron's type plus a DM-written boon; it channels the patron's ability at a later tier | Needs an engine check (§3) |

**Unlock schedule:**
- Three of four chose party levels **1 / 15 / 30 / 45 / 60**:
  - 1: core, plus origin and background;
  - 15: Tier I;
  - 30: Specialty, 1 of 2;
  - 45: Tier II;
  - 60: capstone.
- 15 and 30 sit just before the common evolution levels, and 60 is reachable in a normal campaign.
- gemini-b alone wanted the capstone at 65 to 75.

## 3. What the engine needs: the panel's real finding

All four panellists checked their ideas against the actual code, and found that **most class ideas, from every
proposal, don't work in today's engine as written.** The fixes are small and well-defined:

1. **Open more events to trainer skills.** Trainer rules can only use `passive` and 7 events today. These are reserved
   for abilities, items or statuses:
   - `on_hp_drops_below`, `on_stat_drop` (ability, item);
   - `on_damage_calculation`, `on_hit_taken`;
   - `on_eat_berry`, `on_flinch`;
   - `on_catch_attempt`, `on_bag_use`, `on_protect_hit`.
2. **"Once" needs scopes and the right timing:**
   - **Scope:** `once` today means once *per Pokémon*, so a trainer's "once per battle" fires six times. It needs
     `once: 'trainer' | 'pokemon' | 'switch'`.
   - **Passive rules:** `once` is ignored on passive rules, so a "survive one KO" survives every KO.
   - **FIXED (2026-10-30):** a real bug in today's engine: `claimOnce` runs **before** a rule's conditions are checked
     (`RuleEvaluator.ts:479`, verified). A once-rule with a condition ("once, when HP ≤ 50%") is used up by the first
     hit even when the condition fails, so it never fires. This affects homebrew abilities written that way now, not
     only classes. Worth fixing on its own.
3. **Small additions:**
   - a condition that compares a variable (for the Coordinator's combo counter);
   - party-count conditions for synergies ("party has 3+ of type X", "party has species A and B");
   - the Command action itself (UI plus a turn bracket);
   - a DM "Reveal" on a queued action (Read Aura).
4. **Misreadings to avoid** (true facts about the engine):
   - `survive_fatal_hit` is Sturdy: it only works from full HP.
   - `multiply_damage` only works as a passive.
   - `draining_boost` is Big Root: drain moves only, not Recover.
   - `extend_field_duration` and `force_stab` aren't read from trainer skills yet.

## 4. Decisions only Kendon can make

1. **Trainer Command budget:**
   - **A, per-feature pips:** each Command feature has its own 1–2 uses per battle. Classes without Commands show
     nothing. Favoured by gemini-a, gemini-b and opus-a.
   - **B, shared pool:** every trainer gets 2 "Calls" per battle (3 from level 30) to spend on any Command feature.
     One row of pips, and it naturally limits healing and redirect spam. Favoured by opus-b. The catch: five classes
     have no Commands, so their pool sits unused.
2. **Breeder's identity:**
   - **A, Raised Right:** unevolved Pokémon get bulk (about ×1.2 Def/SpD, not stacking with Eviolite), plus egg moves.
     It rewards declining evolution.
   - **B, Berry Master:** berries ×1.5 and they trigger at 50%.
   - **C, Affection:** the real Gen 6–7 friendship mechanic, with chance-based survives and cures. The critics note it
     means a dice prompt nearly every turn.
   - The panel leans towards A as the core, with B as a specialty.
3. **Scout:** ×1.25 every turn against a slower or not-yet-moved target, **or** only on a Pokémon's first turn on the
   field (more of a burst; plays well with pivoting).
4. **Medic Triage frequency:** every round, **or** 1 per battle (2 at level 45). The critics: "every round with cheap
   Hyper Potions is a stall fortress".
5. **Co-op boss fights:** a boss gets one Command per opposing player, **or** the whole player side shares one Command
   per round.
6. **Partner pairs** (Plusle + Minun): only within one trainer's party, **or** across teammates on the field
   (co-op friendly).
7. **Do milestones also give ability score increases** (D&D style, e.g. +2 at 30 and 60), **or** are ability scores
   fixed at creation?
8. **Specialty choice:** at level 30, after the team has formed (three of four), **or** at 15 (earlier identity).

## 5. Suggested next steps

1. ~~Fix the `claimOnce` ordering bug.~~ Done: `evaluateOwnedRule` in RuleEvaluator.ts, test in OncePerBattle.test.ts.
2. Kendon answers §4.
3. Build the engine pieces from §3. They're needed by any version of this design.
4. Write the 12 classes as data entries, one at a time, each with a test, starting with the four everyone agrees on:
   Ace, Wild Child, Black Belt, Guardian.
5. Synergies can ship first: they need only the party-count conditions.
