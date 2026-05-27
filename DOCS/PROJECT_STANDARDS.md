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

### Button & Icon Affordance
* **No Naked Icons:** Every icon-only button must be an MUI `<IconButton>` equipped with a clear, descriptive `aria-label` for screen reader accessibility.
* **Tactile Targets:** Standard touch targets must be at least `44 × 44px` on mobile viewports. Use MUI’s `size="large"` or custom padding classes (`p-3`) to expand click bounds without expanding visual boundaries.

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

### The "No-Raw-HTML" Rule
* **Text Controls:** Raw HTML tags like `<h1>`, `<p>`, `<span>`, and `<div>` containing orphan text strings are **strictly banned** for rendering copy.
* **Component-First:** All text rendering must use the MUI `<Typography>` component (or a custom theme wrapper applying Tailwind tokens) to enforce strict typography hierarchy, color scales, and system-wide style overrides.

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

* **Structural Division:**
  * `src/components/ui/`: Contains wrapped, branded MUI primitives and micro-interaction components. These must be reusable and isolated from domain state.
  * `src/components/features/`: Contains feature-specific domain components (e.g., `ActiveBattleSheet`, `CharacterStatsCard`) that hook directly into Zustand stores.
* **Linting & Formatting Standard:** Always verify changes by running the project build, lint, or type-checks:
  ```bash
  npm run build
  npm run lint
  ```
  Strictly resolve all compiler warnings. Bypassing type-checking via `// @ts-ignore` or using `any` is unacceptable. Make type declarations descriptive and type-safe.