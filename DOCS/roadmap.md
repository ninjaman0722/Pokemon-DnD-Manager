# Pokémon D&D VTT - Development Roadmap
## Core System Alignment & Engineering Protocol (2026 Edition)

This document outlines the current developmental status of the Pokémon D&D Virtual Tabletop (VTT). It has been audited and updated to reflect the exact state of the codebase, demarcating completed milestones, active integrations, and planned upgrades aligned with our rigorous custom engineering standards.

---

## Phase 1: Foundation & Infrastructure (COMPLETE)
*   **Project Initialization:** React 19 app initialized with Vite, structured routing, Tailwind v4 CSS configuration, and a fully custom system-wide dark mode. `(COMPLETE)`
*   **Database Setup:** Firestore configured with responsive real-time listeners and offline caching. `(COMPLETE)`
*   **Data Modeling:** Type-safe, rigorous Zod validation schemas implemented for Trainers, Pokémon Instances, Moves, and Custom Items. `(COMPLETE)`
*   **Asset Pipeline:** PokéAPI integration for automatic stats and retro Gen 5 sprites fetching. `(COMPLETE)`
*   **Campaign Architecture:** Fully persistent, dashboard-supported campaign layers with Google Firebase authentication for DMs and Players. `(COMPLETE)`

---

## Phase 2: Homebrew Engine & Compendium (PARTIALLY COMPLETE)
*   **DM Compendium:** A searchable Wiki interface that lists official Pokémon species, moves, items, and abilities. `(COMPLETE)`
*   **Banlist / Blacklist System:** A Campaign toggle allowing DMs to black out specific species, moves, or items from player-facing interfaces. `(COMPLETE)`
*   **Compendium Override System:** Allows the DM to intercept and save campaign-specific overrides to official stats, moves, or items. `(COMPLETE)`
*   **Homebrew Laboratories (Custom Builders):** Custom creators fully bound to dynamic builders:
    *   **Bestiary:** Pokemon Species Editor (guided multi-step wizard, custom base stats, type badges). `(COMPLETE)`
    *   **Armory:** Custom Items and crafting workbenches. `(COMPLETE)`
    *   **Spellbook:** Move Forge, Custom Ability Forge, and Type Forge (new types). `(COMPLETE)`
    *   **World Map:** Environment Forge (weather, terrain, hazards). `(COMPLETE)`
    *   **Rulebook:** Condition Clinic (custom statuses) and Trainer Skill Tree. `(COMPLETE)`
*   **Dynamic Parameter & Redux Caching System:** Decoupled parameters from the rules engine code. Created PokéAPI caching slice (`pokeApiSlice`), pre-seeded native battle state slice (`homebrewSlice`), and a shared, reference-counted, real-time subscriber hook (`useDynamicList`) for live scripting dropdown updates. `(COMPLETE)`
*   **Upcoming Feature: The Cartridge System (Import/Export)**
    *   **Status:** `PLANNED`
    *   **Engineering Standards Protocol:** 
        *   **Schema Safety:** Must parse imported JSON cartridges using a strict **Zod schema parser** to detect and reject malformed files, preventing campaign database corruption.
        *   **Native UX Feel:** Wrap the file loading pipeline in React 19's native `startTransition` to prevent UI thread blocking.
        *   **CLS Prevention:** Display interactive visual skeletons and progress metrics for large campaign packs to keep the layout perfectly stable.

---

## Phase 3: Trainer & Party Manager (COMPLETE)
*   **Room Matching:** Simple 4-digit code lobby creation (DM) and room joining (Players). `(COMPLETE)`
*   **Trainer Profiles:** Interactive character sheets with inventory grids, badge displays, and wallet tracking. `(COMPLETE)`
*   **Asymmetric Trainer Grouping:** collapsible DM manager categories (Players, Rivals, Bosses). `(COMPLETE)`
*   **Pokemon Summary Screen:** Implements retro, game-like summaries with live calculations and stat scaling based on levels and active modifications. `(COMPLETE)`
*   **Move Learner UI:** Scarlet/Violet-level moveset pipelines with egg/TM learner interfaces. `(COMPLETE)`
*   **Evolution Wizard Pipeline:** Dynamic evolution trigger system inside the summary sheet. `(COMPLETE)`
*   **Party & PC Box Roster:** Click-to-move drag-and-drop party assignment. `(COMPLETE)`
*   **Advanced PC Roster Upgrades (Wallpapers, Multi-Select, Auto-Sort, Design Studio):** `(COMPLETE)`
    *   **Zero-Blocking Toolbars:** Refactored entire customizer (Wallpaper Designer, Paintbrush, Sort Wizard) to run inline above slots with perfect grid visibility and no overlapping overlays.
    *   **Interactive Box Selector Chips:** Dynamic inline target box selection chips inside the Sort Wizard (glowing cyan when active, slate when inactive, with a unified "All" selector pill).
    *   **300ms CSS Grid Shuffle Animation:** Satisfaction-polished visual scale-down, tilt, and opacity transitions on slots during sorting execution.
    *   **Unified PC Box Design Studio:** A single persistent `tempBoxDesign` draft state that preserves custom wallpaper colors, textures, border effects, and painted slots across toolbar swaps.
    *   **Misclick Cancel Warning Dialog:** Deep structural equality checker comparing draft states with committed layouts, warning users via `ConfirmModal` before discarding edits.
    *   **WCAG Contrast & Sprite Integrity:** Semi-transparent glass backings maintain clean contrast ratios on occupied slots, and pixel-rendering styles preserve retro sprite shapes.

---

## Phase 4: Core Mechanics & Math Engine (COMPLETE)
*   **Lookup Dictionary (`TypeDictionary.ts`):** TypeScript-migrated type effectiveness matrices, handling super-effective, resistant, and immune multipliers. `(COMPLETE)`
*   **Damage Calculator (`DamageCalculator.ts`):** Official Pokémon RPG formulas, unified to support both official `.power` and custom `.base_power` move attributes, and fixed to enforce lowercase STAB matching. `(COMPLETE)`
*   **Initiative System (`InitiativeTracker.ts`):** Turns initiative scores calculated using Speed stats, stage changes, priority, and dice rolls. `(COMPLETE)`
*   **Catching Mechanics (`CatchMechanics.ts`):** Base DC calculators mapping HP levels and status conditions lowercased to align with production Zod schemas. `(COMPLETE)`
*   **Visual Rule Execution Engine (`RuleEvaluator.ts`):** Complete parsed triggers (`on_turn_start`, `on_turn_end`, `on_enter_field`, `on_attack_hit`, `on_damage_taken`) supporting fractional arithmetic, custom status applications, and d20 dice checks. Expanded to support 5 new triggers (fainting, stat drop, using move, weather change, healing), 4 new conditions (holds item, affected by hazard, compare stats, move details), and explicit OR grouping (Condition Groups) in a 100% backward-compatible architecture. `(COMPLETE)`
*   **Type-Safety Migration:** Ported 100% of calculation files to typed TypeScript supported by comprehensive vitest suites. `(COMPLETE)`

---

## Phase 5: The Battle Tracker (VTT Core) (PARTIALLY COMPLETE)
*   **Encounter Builder (`BattleSetup.tsx`):** DM step-by-step setup wizard to stage combatants, configure field settings, and customize raid boss multipliers. `(COMPLETE)`
*   **DM VTT Dashboard (`DMBattlePage.tsx`):** Desktop dashboard showing turn orders, active field effects, custom cards, HP overrides, and scrollable battle logs. `(COMPLETE)`
*   **Pause-for-Roll Resolution (`InterceptModal.tsx`):** DM modal intercepting actions to gather physical d20 rolls, applying hits, misses, and crits. `(COMPLETE)`
*   **Visual Scripting Broadcasting:** Core loops inside `BattleEngine.ts` fully connected to broadcast events to the `RuleEvaluator` (e.g. entry hazards, status ticks, turn start/end, round progression). `(COMPLETE)`
*   **Upcoming Feature: Synchronized Mobile Trainer Battle Panel**
    *   **Status:** `PLANNED`
    *   **Engineering Standards Protocol:** 
        *   **The Modal Exit Protocol:** Every active VTT action menu, item selector drawer, or overlay must feature exactly three escape paths (close button, Escape key trap, spatial dismissal backdrop).
        *   **Focus Trapping:** Use focus traps to ensure players navigating on mobile viewports do not leak tab indexes out of VTT action drawers.
        *   **Unsubscribe Cleanup:** All real-time Firebase battle status subscribers must register active cleanup handlers inside React hooks to prevent leaks:
            ```typescript
            useEffect(() => {
              const unsubscribe = onSnapshot(sessionDoc, (doc) => {
                // update local state
              });
              return () => unsubscribe();
            }, [sessionDoc]);
            ```
        *   **No Orphan Copy:** All combat logs, action titles, and status tickers must use MUI `<Typography>` wrappers rather than raw `<div>` or `<span>` strings.

---

## Phase 6: Advanced Mechanics & Polish (PLANNED)
*   **State Reversion (Tactile Undo Stack)**
    *   **Status:** `PLANNED`
    *   **Engineering Standards Protocol:** 
        *   **Optimistic UI:** Clicking "Undo" must use React 19's native `useOptimistic` hook, immediately snapping the local VTT state back prior to Firestore confirmation, keeping gameplay snappy.
        *   **Action Ticking:** Maintain a rolling chronological VTT actions stack (last 5 commands) inside a Zustand slice store to enable rollback calculation isolation.
*   **Universal Field Auras & Combo check check**
    *   **Status:** `PLANNED`
    *   **Engineering Standards Protocol:** 
        *   All passive team combinations (e.g. Sunny Day boosting Solar Beam speeds) must execute inside `RuleEvaluator.ts` using clean type signatures and robust unit test sheets.
*   **WCAG 2.2 Accessibility Sweep**
    *   **Status:** `PLANNED`
    *   **Engineering Standards Protocol:** 
        *   Verify contrast boundaries across light and dark theme modules.
        *   Ensure dynamic battle logs, roll toasts, and turn alerts deploy ARIA screen reader live regions (`aria-live="polite"` or `aria-live="assertive"`) to announce VTT events.