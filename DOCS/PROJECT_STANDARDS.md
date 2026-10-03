# Project Standards & UI Protocols
## Hybrid Custom + Material-UI / Material Design 3 – 2026 Edition

This document defines our custom engineering and UI standards (Tailwind v4-first, React 19-native, Zustand + Firebase-optimized, “native feel” rules) integrated with Material-UI (MUI v6+) and Material Design 3 (M3) best practices.

All agents must read, understand, and strictly adhere to this document when generating, modifying, or auditing code.

---

## 1. Interaction & Navigation (The "Native" Feel)

### The Modal Exit Protocol
Every Dialog, Modal, Drawer, or overlay must provide exactly three independent, accessible exit paths:
1. **Visual Trigger:** A top-right close icon button. It must default to `opacity-50` and transition smoothly (`duration-150`) to a distinct active state (e.g., `var(--color-hp-low)` on hover/focus). Use the MUI `<DialogTitle>` layout, placing an `<IconButton>` styled via Tailwind variables or wrapped in a reusable `<CloseButton>` component.
2. **Keyboard Escaping:** The `Escape` key must close the viewport. MUI handles this automatically via `<Dialog disableEscapeKeyDown={false}>`. Ensure custom modal wrappers also listen to `KeyDown` events.
3. **Spatial Dismissal:** Clicking the backdrop outside the modal container must dismiss it (`disableBackdropClick={false}`). Always verify modal content clicks do not propagate to the backdrop and trigger accidental closures.

### Focus Trapping & Management
* **Trapping:** Modals and full-screen dialogs must trap focus to prevent keyboard navigation from escaping the active viewport. Use MUI’s built-in `<FocusTrap>` behavior (automatic in `<Dialog>`).
* **Directional Focus:** Upon opening, focus must immediately shift to the first logical interactive element (e.g., primary form field or "Cancel" action), not the "Submit" or destructive buttons.
* **Focus Restoration:** Upon closure, active focus must immediately return to the precise trigger element that initiated the modal. Avoid leaving focus in a dead state or on the body element.

### Button & Icon Affordance (Prevention of Bugs #49-#54)
* **No Naked Icons:** Every icon-only button must be an MUI `<IconButton>` equipped with a clear, descriptive `aria-label` for screen reader accessibility.
* **Tactile Targets:** Standard touch targets must be at least `44 × 44px` on mobile viewports. This is particularly critical for VTT sheet buttons, including **HP increment/decrement selectors**, status condition checkboxes, stat stage reset toggles, and navigation preset switches. Use MUI’s `size="large"` or explicit padding classes (`p-3` or custom minimum heights) to expand click bounds.

---

## 2. Adaptive & Responsive Architecture

### Fluid Scaling & Units
* **No Hardcoded Pixels:** Raw, hardcoded pixel values (e.g., `w-[500px]`, `h-[300px]`) are prohibited for major layout containers. Use responsive percentages, fraction grids, or fluid ranges.
* **Fluid Layouts:** Implement Tailwind `@container` queries for card, list, and detail components so they adjust layout states relative to their parent container rather than the global viewport width.
* **Sizing Safety:** Always use dynamic viewport units (`dvh`, `dvw`) for full-screen drawers, dialogs, and overlays to prevent safari/mobile chrome toolbar overlay clipping.

### Aspect Ratio & Layout Stability
* **Avoid Layout Shifts (CLS):** Set explicit aspect-ratio utility variables or classes (`aspect-square`, `aspect-video`) on all media containers.
* **Skeleton Stability:** MUI `<Skeleton>` placeholders must mirror the exact layout structure, spacing, variant (text, circular, rectangular), and dimensions of the final loaded cards to guarantee zero visual shift during hydration.

---

## 3. Visual Consistency & Design Tokens

### The "No-Raw-HTML" & Input Wrapper Rule (Prevention of Bugs #3, #42, #43)
* **Text Controls:** Raw HTML tags like `<h1>`, `<p>`, `<span>`, and `<div>` containing orphan text strings are **strictly banned** for rendering copy.
* **Component-First:** All text rendering must use the MUI `<Typography>` component (or a custom theme wrapper applying Tailwind tokens) to enforce strict typography hierarchy, color scales, and system-wide style overrides.
* **Nesting Limitations:** Sibling or parent-child nesting of heading/typography components is prohibited (e.g. rendering a `<Typography variant="h3">` inside another `<Typography variant="h2">` or having `<h2>` nested inside `<h3>`). This triggers React hydration failures. If a component accepts a React node as a title, inspect its type and render it directly without wrapping it in an outer `<Typography>` tag.
* **Form Inputs:** Direct usage of raw HTML `<select>`, `<input>`, or `<textarea>` elements is **strictly banned** in component files. Developers must always use custom atomic wrapper components (`<Select>`, `<Input>`, `<NumberInput>`, `<Textarea>`) to ensure access to focus indicators, layout boundaries, and standardized styling.

### Semantic Color Usage
Avoid using arbitrary HSL or HEX codes in components. Leverage the semantic theme properties bound in `src/index.css` and `src/theme.ts`:
* **`primary`:** Major primary call-to-actions (MUI `palette.primary`).
* **`secondary`:** Secondary options, badges, and alternative systems (MUI `palette.secondary`).
* **`danger`:** Destructive actions, low-health indicators, or error states (`var(--color-hp-low)` / MUI `palette.error`).
* **`success`:** Affirmative confirmations, full-health indicators, or status effects (`var(--color-hp-high)` / MUI `palette.success`).
* **`warning`:** Partial alerts or status indicators (`var(--color-hp-med)`).
* **`subtle`:** Subtitle typography, secondary labels, and muted borders (`var(--text-subtle)` / MUI `palette.text.secondary`).

### Shadow & Elevation System
* **Panels & Overlays:** Modals, dialogs, and popovers must use MUI `elevation={3}` combined with Tailwind's theme-aware elevation shadow class (`shadow-xl shadow-black/40`).
* **Cards & Triggers:** Standard cards must hover-scale: start at `elevation={1}` and transition gracefully on hover to `elevation={2}`. Avoid hardcoded, non-theme-aware box-shadows.

---

## 4. Tailwind v4 Styling & Theme-Aware Architecture

Tailwind CSS v4 introduces a CSS-first configuration pipeline. There is no `tailwind.config.js` file.

### Rules of Engagement for Tailwind v4:
* **The Theme Engine:** All custom design tokens, fonts, spacing values, and color palettes must be registered in the `@theme` block in `src/index.css`.
* **Dynamic Themes:** Implement theme changes (e.g. Volcano, Nord, Forest, Lavender, Pokedex) via body data-attributes (`body[data-theme="volcano"]` / `body[data-mode="light"]`) mapping to custom CSS custom properties.
* **Class Isolation:** Avoid using raw HEX or HSL inline classes (e.g., `bg-[#2e3440]`). Use the exposed semantic variables (`bg-[var(--bg-panel)]` or `bg-nord1`) to ensure full theme-switching compatibility.
* **Smooth Transitions:** Apply global theme transition classes or use the multi-property transition utility in `src/index.css` to prevent abrupt color flashes when toggling between themes or modes.

---

## 5. React 19 State, Actions, & Async Transitions

React 19 brings native support for async actions, form status, and state transitions. 

### Modern State Protocols:
* **Async Action Transitions:** For server actions or async mutations (e.g., submitting sheet updates, healing a pokemon, rolling dice), wrap the event handlers in React 19's native `startTransition`.
* **Form Action Integration:** Where applicable, use the `useActionState` (formerly `useFormState`) and `useFormStatus` hooks to manage submission pending states and server responses natively instead of manually setting `const [loading, setLoading] = useState(false)`.
* **Optimistic Updates:** When updating UI elements instantly before database confirmation (e.g. checking a condition, applying item usage), favor React 19's native `useOptimistic` hook within transitions, ensuring rapid UI feedback with safe rollbacks on network failure.
* **Suspense & the `use` Hook:** Use React 19's `<Suspense>` boundary paired with the `use` hook to resolve promises directly in render trees, cutting down boilerplate state variables.

---

## 6. Zustand State Management & Persistence

Zustand serves as our local runtime state engine. To avoid component re-rendering degradation, follow these protocols:

### Selector Hygiene
* **Banned Patterns:** Importing the raw, un-selected store hook is **strictly forbidden**:
  ```typescript
  // BANNED: Causes massive re-renders on any state mutation in the store
  const state = usePokemonStore();
  ```
* **Enforced Pattern:** Always extract specific slices or memoized selector values:
  ```typescript
  // COMPLIANT: Only re-renders if 'pokemonList' references change
  const pokemonList = usePokemonStore((state) => state.pokemonList);
  ```

### Ephemeral vs. Persistent State
* **Zustand:** Ideal for active, fast-changing session data (e.g., active active battle state, selected filters, open panels).
* **Firestore Sync:** Ensure permanent records (e.g., character sheets, campaign logs, user inventory) write through to Firestore. Keep Zustand stores as local read mirrors, populated by real-time sync listeners.

### Queue/Array Design for Multi-Event States (Prevention of Bug #1)
* **Avoid Single-Value Overwrites:** When designing state models that track events occurring in parallel or inside loops (such as multiple Pokémon fainting in a single turn, multiple triggers, or concurrent player input phases), do not store state as a single scalar value or object (e.g. `replacement_info`). Instead, always structure these fields as lists or queue arrays (e.g. `replacement_queue`). 
* **State Processing:** Update state by appending new occurrences to the array and process them sequentially (e.g., shifting the front element off the queue once resolved), guaranteeing that no concurrent event is overwritten or lost during database write operations.

---

## 7. Firebase Real-Time Listeners & Data Safety

### Unsubscribe Cleanups
* **Leak Prevention:** Every single Firestore `onSnapshot` real-time listener must register an active cleanup handler.
* **Hook Integration:** When initializing listeners inside React hooks (like `useEffect`), return the unsubscribe callback directly:
  ```typescript
  useEffect(() => {
    const unsubscribe = onSnapshot(docRef, (doc) => {
      // update state
    });
    return () => unsubscribe();
  }, [docRef]);
  ```
* **Offline Resiliency:** Ensure Firebase offline persistence is enabled. Write UI state with optimistic defaults so the application remains functional under spotty, basement-table network environments.

### Asynchronous State Updates & Cache Pollution (Prevention of Bugs #62, #63)
* **Mount Status Tracking:** Any asynchronous operation (Firestore document query, network call, API dispatch) initiated inside a component's lifecycle must track its active mount status. Use an `isMounted` boolean inside the `useEffect` to abort `setState` calls if the component unmounts before the asynchronous Promise resolves:
  ```typescript
  useEffect(() => {
    let isMounted = true;
    const fetchData = async () => {
      const result = await fetchFromDB();
      if (!isMounted) return; // Prevent setting state on unmounted components
      setState(result);
    };
    fetchData();
    return () => {
      isMounted = false;
    };
  }, [id]);
  ```
* **Global Registry Cleanups:** Hooks that dynamically register keys to shared global structures or singleton objects (such as `AbilityMechanics` or type effectiveness maps) **must** track all keys added during their active lifespan and explicitly delete them inside the cleanup handler on component unmount or campaign room switch.

### Complete Dependency Arrays for Data Hooks (Prevention of Bug #35)
* **No Missing Dependencies:** All dynamic parameters, filter properties (including field name, value, and comparison operator like `==` or `!=`), and paging configurations passed to custom synchronization hooks (such as `useFirebaseCollection` or `useDynamicList`) must be included in the hook's `useEffect` dependency array. This guarantees that the hook correctly tears down the old snapshot connection and re-subscribes to the new query whenever any parameter changes.

---

## 8. Game Mechanics & Mathematical Safety

This application prioritizes **official Pokémon RPG mechanics** over DND tabletop mechanics. The gameplay and VTT features must model the standard game mechanics as closely as possible.

### Core Calculation & Roll Boundaries:
* **Fidelity to Official Formulas:** Core calculations—including standard **Damage Calculation**, **Base Stat Scaling at Level $N$**, **Stat Stage Multipliers**, and **Type Effectiveness Matchups**—must utilize the official Pokémon RPG formulas directly. Introducing raw D&D-style dice rolls (e.g. rolling "$3d6 + 4$ damage") for deterministic calculations is **strictly prohibited**.
* **Role of Dice Rolls (Chance-Based Resolution):** Physical or virtual dice rolling is reserved exclusively to resolve **probabilistic, chance-based Pokémon events**:
  1. **Capture Checks:** Rolling to see if a Pokémon is caught, using the official capture formula translated into a tabletop DC threshold.
  2. **Accuracy & Evasion Checks:** Rolling against a move's active accuracy stage to check if it hits.
  3. **Critical Hits:** Rolling against the Pokémon's current critical hit stage (e.g., $1/24$ base chance).
  4. **Move Secondary Effects:** Rolling to resolve a move's chance to apply status effects (e.g. Flamethrower's $10\%$ burn chance) or stat reductions.
  5. **Volatile Status Checks:** Rolling to determine turn durations for conditions like Sleep or Confusion, and rolling to check if a Pokémon acts through them (e.g. $33\%$ chance to hit self in confusion).
* **Calculation Isolation:** Never perform inline calculations for complex mechanics inside JSX components. Standardize all calculations inside the `src/engine/` or `src/utils/` modules. Export clean, functional formulas with robust Type signatures.
* **Calculated Values:** Always clamp calculated parameters within expected boundaries (e.g., HP cannot fall below `0`, Stats cannot scale negatively).
* **Testing:** Every math formula in `src/engine/` must have accompanying unit tests (`*.test.ts`) validating standard, boundary, and extreme inputs.

---

## 9. Form & Input Handling

* **Schema Validation:** Every form submission, UI sheet input, or network transaction must use React Hook Form integrated with a Zod schema resolver (`zodResolver`).
* **Input Architecture:** Raw HTML `<input>` or `<select>` tags are banned. Always wrap and construct inputs using MUI inputs (like `<TextField>`, `<Checkbox>`, or `<Select>`) styled through your design token layout wrapper.
* **Visual Validation Indicators:** Form controls must render a red highlight borders, inline alerts, or helpful text descriptions using the MUI `<FormHelperText>` component when in an invalid state.

---

## 10. Accessibility (A11Y)

We enforce WCAG 2.2 AA standards as our baseline:
* **Focus Indicators:** Interactive components must display highly visible, theme-appropriate focus outlines (e.g., `ring-2 ring-primary`) during keyboard navigation.
* **Color Contrast:** All text configurations must verify a minimum color contrast ratio of `4.5:1` against their immediate background elements under both dark and light modes.
* **ARIA Dialog Specifications:** All modal custom wrappers must support `role="dialog"` or `role="alertdialog"`, `aria-modal="true"`, and target appropriate `aria-labelledby` headings.
* **Screen Reader Live Regions:** Dynamic, quick-changing feedback mechanisms (like toast alerts or rolling dice totals) must use `aria-live="polite"` or `aria-live="assertive"` regions.

---

## 11. Media Asset Display & Sprite Preservation

Pokemon DND campaigns feature a lot of retro sprite art.
* **Retro Sprite Rendering:** Sprite image assets (e.g., Pokeball indicators, retro pokemon icons, grid tokens) must preserve their pixel-art fidelity. Raw pixel art must never be blurred by standard browser interpolation.
* **Utility Classes:** Always apply the pixelated rendering style: `rendering-pixelated` or `image-rendering: pixelated`.
* **Fallback Systems:** Image tags (`<img>`) must define strict `onError` custom handlers, immediately loading a fallback asset (e.g. a generic Pokéball silhouetted placeholder) rather than displaying a broken image icon.

---

## 12. Component Architecture & Code Hygiene

* **Structural Division (Atomic Design):**
  * `src/components/atoms/`: Contains wrapped, single-purpose primitives (e.g. `Button`, `Input`, `Typography`, `Modal`, `Sprite`). These must be highly reusable, modular, and isolated from domain state.
  * `src/components/molecules/`: Combines multiple atoms into a functional group (e.g. `MoveButton`, `ItemCard`, `StatAdjustmentRow`). These should represent simple interactions.
  * `src/components/organisms/`: Complex, domain-specific, state-aware structures composing atoms and molecules (e.g. `PCBoxGrid`, `InventoryGrid`, `PokemonCombatCard`, `CampaignNavigation`, `AddPokemonModal`). These hook directly into stores or Firebase.
  * `src/components/templates/`: Page-level layouts structuring organisms (e.g. `BestiaryDashboard`, `ArmoryDashboard`, `SpellbookDashboard`).
  * `src/components/common/`: Contextual application-level wrappers (e.g. `ProtectedRoute`).
* **Linting & Formatting Standard:** Always verify changes by running the project build, lint, or type-checks:
  ```bash
  npm run build
  npm run lint
  ```
  Strictly resolve all compiler warnings. Bypassing type-checking via `// @ts-ignore` or using `any` is unacceptable. Make type declarations descriptive and type-safe.

---

## 13. Routing & Data Loaders (Modern Loader Protocols)

* **Route-Driven Data:** Use modern routing (e.g., React Router v7 or TanStack Router) where data is fetched using loader functions. Do not fire side-effect data fetches in `useEffect` on component mount for route-level data.
* **Suspense Integration:** Pair routes with `<Suspense>` boundaries. Components should resolve loaded data using the React 19 `use` hook, eliminating standard boilerplate like loading spinner states in leaf components.

---

## 14. Error Boundaries & Fallback Protocols

* **Zero White-Screens:** Banish application-wide crashes. Every major feature dashboard (e.g., Bestiary, Armory, Campaign Dashboard) and route template must be wrapped in a React Error Boundary (`react-error-boundary`).
* **Visual Fallbacks:** Define custom, non-disruptive, theme-aware error card fallbacks. These should clearly show that a sub-feature has crashed, log the error to telemetry, and provide a "Try Again" button that resets the boundary state.

---

## 15. Accessibility & Motion Controls (Reduced Motion)

* **Respect User Preferences:** Dynamic UI transitions and animations (whether pure CSS transitions or Framer Motion) must respect the user's OS preference for reduced motion.
* **Implement Media Queries:** Always wrap layout scaling animations or extensive translation/rotational effects in Tailwind's `motion-safe:` modifier or check the user's motion preference using Framer Motion's `useReducedMotion` hooks:
  ```css
  @media (prefers-reduced-motion: reduce) {
    * {
      animation-delay: -1ms !important;
      animation-duration: 1ms !important;
      animation-iteration-count: 1 !important;
      background-attachment: scroll !important;
      scroll-behavior: auto !important;
      transition-duration: 0s !important;
      transition-delay: 0s !important;
    }
  }
  ```

---

## 16. Expanded Quality Control & Test Coverage

* **Automated Component Verification:** In addition to mathematical isolation tests in `src/engine/__tests__/`, standard custom hooks and complex interactive components (such as form workflows and modal gates) must be validated with component tests (Vitest + React Testing Library).
* **E2E Validation:** Major end-to-end flows (e.g., creating custom homebrew abilities, setting up a battle lobby, performing initiative loops) must be validated using Playwright integration flows under multiple responsive viewport simulations.

---

## 17. Tooling: Biome & ESLint Flat Config

* **Code Formatting:** The project relies on Biome for swift, uniform formatting and linting. Every code contribution must conform to `biome.json` rules.
* **Lint Enforcements:** Flat configuration format (`eslint.config.js`) manages deep structural static analysis. All warnings and errors must be resolved in local environments before checking in code. Bypassing compilation checks is prohibited.

---

## 18. Commit & Repository Hygiene

* **Conventional Commits:** All git commits must adhere to the Conventional Commits specification:
  * `feat: ...` for a new feature.
  * `fix: ...` for a bug fix.
  * `docs: ...` for documentation changes.
  * `style: ...` for changes that do not affect the meaning of the code (formatting, white-space, etc.).
  * `refactor: ...` for a code change that neither fixes a bug nor adds a feature.
  * `test: ...` for adding missing tests or correcting existing tests.
  * `chore: ...` for updates to build scripts, dependencies, or configuration.
* **Branching Strategy:** Keep branch names semantic and descriptive, prefixed by context (e.g. `feature/character-sheet`, `bugfix/initiative-rounding`).

---

## 19. Repository Settings & Publishing Safety

### Official Repositories
* **Main Repository:** [ninjaman0722/Pokemon-DnD-Manager](https://github.com/ninjaman0722/Pokemon-DnD-Manager)

### Pre-Push Verification Protocol
To ensure the integrity of the main branch on GitHub, **never push unverified code**. 
1. **Command Execution Safety:** Antigravity operates on a secure standard requiring manual user confirmation for terminal commands (including `git push`).
2. **Mandatory Local Testing:** Before proposing or performing any git push, the agent or developer **must** verify the codebase compiles and passes linting checks:
   ```bash
   npm run build
   npm run lint
   ```
3. **Automated Enforcement (Git Pre-Push Hook):** An automated pre-push hook is installed at `.git/hooks/pre-push`. Any attempt to run `git push` will automatically trigger `npm run build && npm run lint`. If either fails, the push is immediately blocked. Never bypass this hook.

---

## 20. Homebrew Extensibility & Engine Property Abstraction

To ensure that homebrew abilities and items are 100% supported and never break, all developers and agents must adhere to the **Principle of Co-Equal Engine Properties**.

### The Rule of Property Abstraction:
Never hardcode static list checks of Pokémon ability/item IDs directly inside formula layers, action resolutions, status calculations, or damage rules. Instead, write centralized, co-equal utility helper functions that inspect **both** classic main-series IDs (for backwards compatibility) **and** generic property variables in the `ability` and `held_item` JSON objects.

### Verification and Test-Driven Enforcement:
When implementing or modifying combat rules, you must write co-equal test suites in `src/engine/__tests__/`. For every official ability test, you must include a corresponding test case verifying that a **custom homebrew ability** utilizing the dynamic schema property behaves identically to the official one.

---

## 21. The Three-Pillar Accountability & Validation Framework (SSoT)

To ensure absolute engineering accountability, eliminate hallucinations, and prevent code regressions as we scale the battle engine, all development must strictly treat **Smogon Showdown references** and **JSON backlogs** as our **Single Source of Truth (SSoT)**. We enforce a **Three-Pillar Accountability Protocol**:

### Pillar 1: Backlog & Reference Curation (Accountability Records)
* **Backlogs (`DOCS/*_backlog.json`):** Holds lists of all uncompleted abilities, items, moves, statuses, or field mechanics that must be implemented.
* **References (`DOCS/*_reference.json`):** Holds curations of real Showdown/Smogon rules and PokéAPI descriptions fetched and compiled via our scripting pipeline (e.g., `scripts/build_references.ts`).
* **Protocol:** Before implementing any new mechanic, agents MUST read the active `.json` reference file to gather the exact mechanical specifications and avoid hallucinating edge cases.

### Pillar 2: The "Vitest Backlog Guard" (Automated Backlog Tracking)
* **Rule:** An implemented mechanic (ability, item, move, status, weather, hazard, etc.) **cannot** be removed from its respective backlog list unless a corresponding automated unit test (written in Vitest) is present, executed, and passing.
* **Verification:** DMs or scripts can run automated verification tools (e.g., `remove_from_backlog.ts`) to ensure that test coverages match implemented keys, creating a transparent, auditable paper trail of completed tasks.

### Pillar 3: Zod Schema-Driven Custom Rules
* **Rule:** Every dynamic condition and action defined inside homebrew abilities, held items, moves, or custom status triggers must validate cleanly against our Zod schema configurations in `src/schema/index.ts` and compile against `src/engine/rules/RuleDictionary.ts`.
* **Verification:** A standard validation test suite (`RuleCompilation.test.ts`) must routinely assert that all JSON-defined rules match registered triggers, preventing typos, deprecated properties, or illegal arguments from ever entering production code.

## 22. MCP & Agent Tooling Guardrails

**1. The Memory Hierarchy (mem0 vs Local Files):**
The Orchestrator and agents utilize the `mem0` MCP server to persist tabletop rulings and campaign history across chat sessions. However, **local markdown files are absolute.** If a retrieved `mem0` memory conflicts with a rule written in `PROJECT_STANDARDS.md` or `AGENTS.md`, the local Markdown file ALWAYS takes priority.

**2. UI Prototyping Constraints (StitchMCP):**
StitchMCP is authorized for rapid layout scaffolding. However, any agent utilizing Stitch to generate a UI screen MUST manually refactor the raw output before saving the file. Raw HTML and generic CSS are banned; all Stitch output must be translated into strictly typed MUI v6 primitives and Tailwind v4 utility classes.

**3. Data Verification (Firestore & PokeAPI):**
Agents are strictly prohibited from hallucinating database structures or base game stats. When writing logic, agents must use `google-cloud-firestore` to verify the actual shape of the NoSQL database, and `pokemon-mcp-server` to fetch the true base stats of a Pokémon or move.