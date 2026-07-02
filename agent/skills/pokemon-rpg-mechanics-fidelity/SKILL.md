# Skill: Pokémon RPG Mechanics Fidelity & Core Formulas

## Description
Provides absolute mathematical specifications and structural references for official Pokémon RPG algorithms (including damage equations, stat scaling, type multipliers, and status tick durations), alongside guidelines on translating chance-based RPG events into D20 DC dice roll thresholds.

## Goal
To implement deterministic, high-fidelity Pokémon RPG game logic in the battle engine while mapping all probabilistic (chance-based) outcomes to tactile, table-friendly dice rolls.

## Instructions
1. **Deterministic Calculations (Formula First):** 
   - Utilize the official Pokémon RPG calculations and formulas already implemented in the codebase (or standard official RPG algorithms) for base stats scaling, active stat stages, type effectiveness, and move damage calculations. Never substitute these with tabletop rolling dice damage models.

2. **Probabilistic Events (Dice-Based Resolution):**
   - Map luck-based game mechanics to d20 or percentage checks in active VTT gameplay:
     - **Capture Checks:** Use the capture calculation already implemented in the program to determine the relative d20 DC threshold check for players.
     - **Accuracy & Evasion Checks:** Use active accuracy and evasion stat stages to determine move hit thresholds.
     - **Move Secondary Effects:** Map move status/effect percentages (e.g. 10% burn, 30% paralysis) to clear d20 or d100 check thresholds.
     - **Critical Hits:** Map base or modified critical hit stages directly to d20 critical check rules.

3. **Isolated Testing:**
   - Place all game mechanics algorithms in isolated, pure-function utilities within `src/engine/` and write detailed unit test files (`*.test.ts`) mapping typical outputs, extreme stats, and edge case parameters.

## Constraints
- **CRITICAL:** Do NOT substitute rolling dice sets (e.g. "$4d6$ fire damage") for moves or actions. Moves must always use base power and stat ratios.
- **CRITICAL:** Never execute math calculations in JSX files. All logic must be decoupled, testable, and strictly typed.
