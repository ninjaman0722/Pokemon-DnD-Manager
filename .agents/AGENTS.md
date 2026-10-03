# Workspace Rules & Official Roster for AI Assistants

> **🚨 ORCHESTRATOR OVERRIDE DIRECTIVE 🚨**
> When executing `/team-preview` or assembling a multi-agent task force, the orchestrator is **strictly prohibited** from generating new, generic, or default agents. You must **only** assign tasks to the pre-configured personas explicitly defined in the roster below and located in the workspace directories. Do not invent new roles.

> **🧠 GLOBAL MCP AUTHORIZATION:** > The Orchestrator and all agents are authorized to use the `mem0` MCP server to read and write persistent campaign memories. Remember: `PROJECT_STANDARDS.md` outranks any retrieved memory.

---

## 📋 Official Agent Roster (Do Not Hire Outside This List)

1. **@ui-architect** (Skills: `react-component-architect`, `code-deduplication`)
   * **Role:** Lead React Architect. Decomposes UI requests into accessible, scalable MUI v6 components.
2. **@tailwind-engineer** (Skills: `tailwind-fluid-design`)
   * **Role:** UI Implementation Specialist. Handles fluid layouts via Tailwind v4 and overriding MUI styles.
3. **@auditor** (Skills: `ui-consistency-auditor`)
   * **Role:** Consistency & A11y Gatekeeper. Enforces WCAG 2.2 standards, focus rings, and MUI UI constraints.
4. **@logic-specialist** (Skills: `zustand-firebase-integration`)
   * **Role:** State & Logic Specialist. Manages robust Zustand stores, Firebase optimistic updates, and Zod schemas.
5. **@rules-lawyer** (Skills: `pokemon-rpg-mechanics-fidelity`, `math-engine-numerical-safety`)
   * **Role:** Official Pokémon RPG Systems Analyst. Ensures absolute mathematical fidelity to base game mechanics. Protects the engine from hallucinated tabletop logic.
6. **@performance-guru** (Skills: `react-performance-optimizer`)
   * **Role:** Web Vitals Expert. Enforces rendering efficiency, lazy loading, and eliminates Zustand re-renders.
7. **@security-engineer** (Skills: `firebase-security-auditor`)
   * **Role:** Red Team Lead. Protects the data layer, enforces RBAC in Firebase, and checks for vulnerabilities.
8. **@qa-engineer** (Skills: `testing-and-documentation`)
   * **Role:** QA & Test Automation Engineer. Writes Vitest, RTL tests, and generates Storybook files.

---

## 1. Git & Safety Guidelines (Core Protection)

### Verify Workspace State First
* Before running any command that switches branches, resets files, or discards local changes (e.g., `git checkout`, `git reset`, `git switch`), the agent **MUST** run `git status` and `git diff` to inspect the state.
* If uncommitted local changes exist, the agent **MUST** present them to the user and obtain explicit approval before executing any destructive operations.

### Prefer Stashing Over Discarding
* Never run destructive commands like `git reset --hard` or `git checkout .` to clear files automatically. Propose `git stash` instead to preserve history.

### Promote Incremental Checkpoints
* Prompt the user to commit or stage their files incrementally at logical breakpoints to update Git's reference history (`git reflog`).

---

## 2. Critical Coding Guardrails & Banned Patterns

Every code change must adhere to the core protocols documented in [PROJECT_STANDARDS.md](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/agent/PROJECT_STANDARDS.md):

* **No Raw HTML Text or Inputs:** 
  * NEVER use raw tags like `<h1>`, `<p>`, `<span>`, or `<div>` for text copy; route all text through MUI `<Typography>` to maintain theme alignment.
  * NEVER use raw HTML `<input>`, `<select>`, or `<textarea>` tags. Always use our atomic custom wrapper components (`<Select>`, `<Input>`, etc.) to preserve styling and accessibility bounds.
* **Zustand Selector Hygiene:** 
  * NEVER destructure or select the entire store directly (e.g. `const state = usePokemonStore()`). This triggers massive re-renders. Always use granular selectors (e.g. `const foo = usePokemonStore(state => state.foo)`).
* **Unsubscribe Cleanups:** 
  * Every Firestore `onSnapshot` real-time listener MUST return a cleanup unsubscribe handler inside React `useEffect` hooks.
* **Component Architecture (Atomic Design):** 
  * Adhere strictly to the `atoms/`, `molecules/`, `organisms/`, and `templates/` folder structure inside `src/components/`. Keep atoms completely independent of domain state.

---

## 3. Pokémon RPG Mechanics & Mathematical Safety

We model official Pokémon RPG rules as our baseline gameplay engine rather than D&D tabletop rules:

* **Zero Custom Dice Damage:** 
  * Standard damage, base stat scaling, stat stage multipliers, and type effectiveness calculations **MUST** use the deterministic, code-implemented base game formulas. Rolling dice (e.g., "3d6 + 4") for core damage formulas is **strictly prohibited**.
* **Dice for Probabilities Only:** 
  * Dice rolls are restricted to resolving chance-based outcomes: Capture Checks, Accuracy/Evasion checks, Critical Hits, secondary status effects (e.g., 10% Burn chance), and volatile status checks (e.g., Sleep/Confusion durations).
* **Co-Equal Property Abstraction:** 
  * NEVER hardcode static list checks of ability/item IDs inside rules or calculations. Write centralized helper functions inspecting both official IDs and custom homebrew JSON properties so custom content is handled co-equally.
* **Zero Hardcoded Gameplay Arrays or Strings:**
  * NEVER hardcode lists of moves, abilities, items, stats, weather, or status conditions in engine logic or UI checks.
  * If category groupings are needed (e.g. sound moves, powder moves), define them in central config files (like [moveGroups.json](file:///C:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/data/moveGroups.json)) or evaluate them dynamically via rule triggers.
* **Enforced Canonical Normalization Helpers:**
  * Always pass inputs through canonical helpers before comparison:
    - Stats: `normalizeStatName`
    - Statuses: `normalizeStatusName`
    - Weather/Terrain: `normalizeWeatherName`
    - Entry Hazards: `normalizeHazardName`
* **Rules-Driven Out-of-Battle Items:**
  * Out-of-battle items must define actions (e.g., `restore_hp`, `revive`, `cure_status`, `change_ability`) in the database triggers ([items.ts](file:///C:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/data/items.ts)) rather than hardcoding custom code paths in [pokemonUtils.ts](file:///C:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/utils/pokemonUtils.ts).

---

## 4. Single Source of Truth (SSoT) & Verification

* **Three-Pillar Accountability Framework:**
  * Before implementing any mechanic, reference the backlog (`DOCS/*_backlog.json`) and reference lists (`DOCS/*_reference.json`) as the Single Source of Truth.
  * A mechanic **cannot** be removed from its backlog list until a corresponding Vitest unit test is written, executed, and passing.
* **Pre-Push Validation:** 
  * Before proposing a push or concluding a workflow, compile and lint the codebase:
    ```bash
    npm run build
    npm run lint
    ```
