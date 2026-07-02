# Pokémon Battle Turn Sequence & D&D Combat Integration Guide

This document provides a complete English translation and structural analysis of the Pokémon turn execution sequence (adapted from the official Pokémon Wiki `ターン` article). It aligns with modern **Generation 8/9 standards** and maps RPG battle flow directly to the **D&D 5e Action Economy** for use in your tabletop campaign.

---

## 🧭 The Core Turn Structure Overview

Pokémon uses a **simultaneous command turn system** where both trainers issue instructions during a single action-selection window. The battle engine then resolves these actions in a deterministic sequence divided into five rigorous phases:

1. **Phase 1: Entry & Deployment (繰り出し)**
2. **Phase 2: Action Selection (行動選択)**
3. **Phase 3: Pre-Execution Phase (確定 & 補正)**
4. **Phase 4: Action Execution (ポケモンの行動 - わざの使用)**
5. **Phase 5: Round-End Cleanup (ターン終了時の処理)**

---

## ⚡ Phase-by-Phase Execution Order

### Phase 1: Entry & Deployment (繰り出し)
When Pokémon enter the battlefield—either at the start of a battle, after switching, or replacing a fainted ally—the following sequence triggers:

1. **Ball Animation & Cry**: Pokémon enters, displaying size/weight visual effects.
2. **Shiny / Ribbon Effects**: Glowing cosmetic sparkles trigger.
3. **Form Changes**: Instant state adjustments.
4. **Hazard Event Block**: Entry hazards trigger in the order they were placed on the field:
   - **Toxic Spikes**: Inflicts Poison (1 layer) or Badly Poison (2 layers). Ground-type Pokémon absorb/clear Toxic Spikes.
   - **Spikes**: Deals flat damage based on layers (1/8th, 1/6th, or 1/4th Max HP).
   - **Stealth Rock**: Deals damage scaled by type-effectiveness against Rock (from 3.125% up to 50% Max HP).
   - **Sticky Web**: Lowers the Speed stage by 1.
5. **Healing & Recovery Intercepts**: Healing Wish / Lunar Dance triggers.
6. **On-Entry Ability Event Block** (Triggers in order of active Speed stats):
   - **Weather/Terrain Setters**: Drizzle, Drought, Sand Stream, Grassy Maker, Electric Maker, Psychic Maker, Misty Maker.
   - **Stat Debuffers**: Intimidate.
   - **Scouting Abilities**: Frisk, Anticipation, Forewarn.
   - **Transformations**: Protean / Libero, Imposter.
7. **On-Entry Item Block**: Booster Energy, Room Service, and Field Seeds (Grassy, Electric, Misty, Psychic Seeds) activate.

---

### Phase 2: Action Selection (行動選択)
Trainers simultaneously input one of four fundamental commands:
- **FIGHT (たたかう)**: Selects a move. In addition, mechanics like Mega Evolution are declared in this window.
- **SWITCH (ポケモン)**: Recalls the active Pokémon to deploy a teammate.
- **BAG (バッグ)**: Utilizes an item from the bag (restricted to single-player / DM scenarios).
- **ESCAPE (にげる) / CONCEDE (こうさん)**: Standard escape or surrender checks.

---

### Phase 3: Pre-Execution Phase (確定 & 補正)
Once actions are locked, the engine determines the exact turn order:

1. **Priority Modification Items**: Quick Draw, Quick Claw, and Custap Berry check.
2. **Escape/Forfeit**: If escape is selected, combat immediately halts.
3. **Switches**: Recalls and deployments resolve in order of the *switching-out* Pokémon's Speed.
   - **Pursuit (おいうち) Intercept**: If an opponent uses Pursuit on a switching target, the attack is executed immediately *before* the switch resolves.
4. **Trainer Bag Items**: Items resolve in order of Speed.
5. **Form & State Changes**: Mega Evolution executes in order of Speed.
6. **Charging / Focus Moves**: Moves requiring preparation (Focus Punch, Shell Trap, Beak Blast) lock in their focus stance.

---

### Phase 4: Action Execution (ポケモンの行動 - わざの使用)
Active Pokémon execute their moves in order of Speed, taking into account **Move Priority Stages** (+5 to -7), **Speed Stages** (-6 to +6), and active **Tailwind / Trick Room** fields.

For each individual attack execution, the engine runs the following checklist:

```mermaid
graph TD
    A[Start Move Execution] --> B[Immobilization Check: Sleep/Paralysis/Confusion]
    B -->|Passed| C[Damp/Explosion Check]
    C -->|Passed| D[Attack Redirection: Follow Me/Storm Drain]
    D --> E[Accuracy & Evasion roll]
    E -->|Hit| F[Wonder Guard & Type Immunity check]
    F -->|Allowed| G[ContactRecoil check: Rough Skin]
    G --> H[Damage Resolution & Sturdy check]
    H --> I[Scripted Secondary Effects: on_attack_hit rules]
    I --> J[Contact Status checks: Static/Flame Body]
```

1. **Immobilization Check**:
   - **Sleep / Freeze**: Consumes sleep turns (waking up) or rolls thaw checks.
   - **Flinch**: Checks if fainted or flinched earlier.
   - **Taunt / Gravity / Heal Block**: Checks if the selected move is blocked.
   - **Confusion / Paralysis**: Confusion rolls a self-damage check (1/3rd chance). Paralysis rolls fully-paralyzed check (1/4th chance).
   - **Infatuation**: Infatuation rolls immobilize check (1/2 chance).
2. **Move Redirection**: Lightning Rod / Storm Drain / Follow Me diverts single-target moves.
3. **Accuracy & Evasion Roll**: Evaluates if the attack hits or misses.
4. **Wonder Guard / Type Immunity**: Ignores attacks that are not super-effective (Wonder Guard) or target immune types (e.g., Ground vs Flying).
5. **Protecting / Defensive Barriers**: Checks if blocked by Protect, Detect, Aurora Veil, King's Shield, Obstruct, or Baneful Bunker.
6. **Damage Resolution**: Calculates raw damage, checking for **Critical Hits**, **STAB (Same Type Attack Bonus)**, and **Type Multipliers**.
7. **Survival Sturdy Checks**: If a target has Sturdy or Focus Sash and is hit at 100% HP, they survive with exactly 1 HP.
8. **Contact Recoil**: Physical contacts trigger Rough Skin / Iron Barbs recoil damage.
9. **Visual Script Execution (`on_attack_hit`)**: Executes our homebrew rules (e.g., Stat stage drops, custom life-steals).
10. **Secondary Status Afflictions**: Evaluates secondary effects (e.g. 10% burn from Flamethrower).
11. **Contact Status Afflictions**: Contact physical moves check for Flame Body (burn), Static (paralysis), Effect Spore (poison/paralysis/sleep), or Poison Point (poison).

---

### Phase 5: Round-End Cleanup (ターン終了時の処理)
At the end of the round, passive damage, weather ticks, and field timer expirations are resolved in a strict Speed-order sequence:

1. **Weather Effects**:
   - Weather expiration (Sandstorm/Rain/Sun ends).
   - Weather passive ticks (Sandstorm damage, Dry Skin/Solar Power damage, Rain Dish/Ice Body recovery).
2. **Wish / Future Sight**: Wishes heal active Pokémon; Future Sight damage strikes.
3. **Field Hazard ticks**: G-Max Wildfire continuous damage.
4. **Passive Recovery**: Grassy Terrain heals, Leftovers/Black Sludge heals.
5. **Status Recovery Abilities**: Shed Skin / Hydration status cures.
6. **Passive Status Ticks**:
   - **Leech Seed**: Drains HP from target to healer.
   - **Poison / Burn**: Poison/Burn damage ticks. Bad Poison increments its turn counter and scales damage.
   - **Nightmare / Curse**: Ghost-type Curse and Nightmare damage ticks.
   - **Salt Cure**: Salt Cure damage ticks.
7. **Status Timers Expiration**: Taunt, Encore, Disable, Magnet Rise, Heal Block, and Embargo timers decrement and expire.
8. **Yawn Ticks**: Yawned targets fall asleep.
9. **Perish Song**: Perish Song count ticks down. If it hits `0`, the affected Pokémon instantly faints.
10. **Side Barriers Expiration**: Tailwind, Reflect, Light Screen, Safeguard, and Aurora Veil decrement and clear (Host clears first, Guest second).
11. **Global Barriers Expiration**: Trick Room, Gravity, Water/Mud Sport, and Terrains (Electric/Grassy/Psychic/Misty Terrains) decrement and clear.
12. **End-Turn Ability Triggers**: Speed Boost increases Speed stage; Moody boosts one stat by +2 and lowers another by -1.
13. **Orb Item Ticks**: Toxic Orb and Flame Orb activate, poisoning or burning the user.
14. **Form Reversions**: Zen Mode, Shields Down, Power Construct.
15. **Eject Pack / Replacement**: Recalls Pokémon and deploys fainted replacements.
