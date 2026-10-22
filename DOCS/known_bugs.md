# Pokémon D&D VTT - Known Bugs Ledger
## Audit Date: 2026-05-29 (Codebase Security & Stability Sweep)

This ledger serves as the authoritative central repository for tracking active logical bugs, user interface anomalies, architectural limitations, and unit test coverage gaps across the Pokémon D&D Virtual Tabletop (VTT). 

> [vanilla CSS / Premium Design Standard]
> **Engineering Protocol:** Do not attempt to fix these bugs directly in the source code. Only document them here. Use the detailed blueprints provided under each issue to structure future refactoring tasks.

---

## 📂 Active System Bugs & Anomaly Registry

```mermaid
graph TD
    classDef bug fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#f8fafc;
    classDef UI fill:#1e3a8a,stroke:#3b82f6,stroke-width:2px,color:#f8fafc;
    classDef arch fill:#312e81,stroke:#6366f1,stroke-width:2px,color:#f8fafc;
    
    B1[Bug #1: Double-Faint Switch Glitch]:::bug
    B2[Bug #3: React Hydration Header Mismatch]:::UI
    B3[Bug #4: Broken Username Uniqueness Check]:::bug
    B4[Bug #5: Ephemeral PC Wallpaper Loss]:::bug
    B5[Bug #6: SPA State-Wiping Page Reloads]:::UI
    B6[Bug #7: Custom Type Offensive Lock]:::arch
    B7[Bug #8: Catch Formula NaN Crash Risk]:::bug
    B8[Bug #9: Empty Sprite Duplicate Network Call]:::UI
    B9[Bug #10: Undefined Permissions Lockout]:::bug
    B10[Bug #11: Broken Level Scaling in Combat Math]:::bug
    
    B11[Bug #12: Non-Functional Weather in Combat Math]:::bug
    B12[Bug #13: Crits Fail to Ignore Stat Stages]:::bug
    B13[Bug #14: Burn Fails to Reduce Physical Attack]:::bug
    B14[Bug #15: Flat HP Confusion Self-Damage]:::bug
    B15[Bug #16: Blown-Out Accuracy/Evasion Stage Math]:::bug
    B16[Bug #17: Broken Move Redirection on Faint]:::bug
    B17[Bug #18: Missing Target Defense Exceptions]:::bug
    B18[Bug #19: Manual Status Immobilization Overrides]:::bug
    B19[Bug #20: Hardcoded STAB Multipliers]:::bug
    B20[Bug #21: Sticky VTT Card Hover Actions]:::UI
    B21[Bug #22: Wide-Open Firestore Security Rules]:::bug
    B22[Bug #23: Playback Faint Mid-Round Action Loss]:::bug
    B23[Bug #24: Environmental Cleanup Faint Double Round Increment]:::bug
    B24[Bug #25: Stale Playback History Corruption]:::bug
    B25[Bug #26: Playback HUD Lockout / Hidden Preview Mode]:::UI
    B26[Bug #27: Move Name Replace Crash in TurnResolutionModal]:::bug
    B27[Bug #28: Missing Attack Target Redirection on Switch]:::bug
    B28[Bug #29: Timeline Alignment Shift on Mid-Round Switch/Faint]:::UI
    B29[Bug #30: React Fast Refresh Violations in PokemonCombatCard]:::UI
    B30[Bug #31: Prefer-Const Lint Violations in Engine Modules]:::bug
    B31[Bug #32: Legacy JavaScript File Parsing Failures in old_src]:::bug
    B32[Bug #33: Empty Sprite URL Browser Redundant Network Requests]:::UI
    B33[Bug #34: Shared Subscription Clash in useDynamicList]:::bug
    B34[Bug #35: Stale Filter Queries in useFirebaseCollection]:::bug
    B37[Bug #37: Naked `<select>` Tags and Missing Focus Rings in `PCBoxGrid.tsx` & `DMBattlePage.tsx`]:::UI
    B38[Bug #38: Inaccessible Slide-in Action Bar in `TrainerPartyRoster.tsx` (Hover-Only Lock)]:::UI
    B39[Bug #39: Missing `aria-label` Attributes on Sidebar Icon Buttons]:::UI
    B40[Bug #40: Ghost Tab-Stops (Invisible Focused Controls) in `TrainerListSidebar.tsx`]:::UI
    B41[Bug #41: Missing Error Boundary Safety Gates on Main Dashboards]:::UI
    B42[Bug #42: Banned Raw HTML Text Tags Rendering Copy (Violates "No-Raw-HTML" Rule)]:::UI
    B43[Bug #43: Direct Usage of Banned Raw HTML `<select>` and `<input>` Elements]:::UI
    B44[Bug #44: Accessibility Violation: Hidden Checkbox for Shiny Toggle]:::UI
    B45[Bug #45: Focus Containment & Spatial Dismissal in Custom Floating Layouts]:::UI
    B46[Bug #46: Viewport-Relative Columns in TrainerPartyRoster.tsx (Container Query Gaps)]:::UI
    B47[Bug #47: Monolithic Single-Column Layout in InventoryGrid.tsx (Container Query Gaps)]:::UI
    B48[Bug #48: Hardcoded Columns in PCBoxGrid.tsx causing Slot Squishing]:::UI
    B49[Bug #49: Tiny HP Incrementor/Decrementor Touch Target Sizes]:::UI
    B50[Bug #50: Microscopic Stat Stage Reset Touch Target Sizes]:::UI
    B51[Bug #51: Sub-Standard Touch Target Sizing in Navigation Presets & Toggles]:::UI
    B52[Bug #52: Sub-Standard Touch Target Sizing in PCBoxGrid Toolbar Custom Buttons]:::UI
    B53[Bug #53: Micro-Sized Sidebar Category Touch Target Controls]:::UI
    B54[Bug #54: Below-Standard Sizing in Small Button Presets (size="sm")]:::UI
    B55[Bug #55: Non-Existent Utility Class clamp-2 in ItemCard.tsx causing Text Overflow]:::UI
    B56[Bug #56: Viewport-Driven Typography Scaling vs Panel Containment]:::UI
    B57[Bug #57: Hardcoded Color Palette in DynamicRuleBuilder.tsx (Design Token Bypass)]:::UI
    B58[Bug #58: Hardcoded Slot Backgrounds in PCBoxGrid.tsx (Design Token Bypass)]:::UI
    B59[Bug #59: Unreferenced Spacing Variables in src/index.css]:::UI
    B60[Bug #60: Missing Dialog Description Anchors in Modals]:::UI
    B61[Bug #61: High-Frequency Rendering Degradation on Mouse Movement in TrainerManager.tsx]:::arch
    B62[Bug #62: Asynchronous Firestore Subscription Memory Leak in PokemonCombatCard.tsx]:::arch
    B63[Bug #63: Dynamic Homebrew Rules Cache Memory Leak in DMBattlePage.tsx]:::arch
    B64[Bug #64: Missing Route-Level and Modal Code Splitting (Lazy Loading)]:::arch
    B65[Bug #65: Lack of React Component Memoization on Heavy Cards and Grids]:::arch
    B66[Bug #66: Cumulative Layout Shift (CLS) from Dynamic Sprite and Icon Assets]:::arch
    B67[Bug #67: Dead UI Code / Uncontrolled Search Input in TrainerListSidebar.tsx]:::arch
    B68[Bug #68: Outdated esbuild Compiler Dependency (DNS Rebinding Vulnerability)]:::bug
    B69[Bug #69: Unrestricted Firebase API Key in GCP (Missing HTTP Referrer restrictions)]:::bug
    B70[Bug #70: Divergent Double Capture Engines & Blind Species Capture Rates]:::bug
    B71[Bug #71: Stat Stage Bounds Clamping Safeguards missing at runtime in VTT]:::bug
    B72[Bug #72: PC Box Customization Sync Omission]:::bug
    B73[Bug #73: Mathematical Infidelity vs D&D Dice Damage]:::bug
    B74[Bug #74: Design Token Bypass in DynamicRuleBuilder UI]:::UI
    B75[Bug #75: MoveDataSchema Validation Mismatch]:::bug
    B76[Bug #76: CustomAbilitySchema Absence]:::bug
    B77[Bug #77: Rules Dictionary Visual Descriptors Gap]:::bug
    B78[Bug #78: Event Parameter Trigger Runtime Omissions]:::bug
    B79[Bug #79: Hardcoded Gameplay Mechanic Overrides]:::bug
    B80[Bug #80: Type Effectiveness Threading & Double-Dipping]:::bug
    B81[Bug #81: Ability Forge Ghost Fields]:::UI
    B82[Bug #82: Inconsistent ItemDataSchema Trigger Defaults]:::bug
```

---

---

## 📂 Active System Bugs & Anomaly Registry

### [Bug #9] Browser Re-download & Hydration Stutter on Empty Sprite URLs

*   **Status:** `DOCUMENTED`
*   **Module:** Atom UI Component (`PokemonSprite.tsx`)
*   **Severity:** Minor (Wastes user bandwidth, duplicates page loading on fainted/missing entries)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Console logs frequently throw warnings regarding empty string assignments to `<img>` tags. This leads to duplicate network queries and performance stuttering, particularly on large grid views like the Bestiary or Trainer Manager rosters.

#### 2. Root Cause Analysis
Inside [PokemonSprite.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/atoms/PokemonSprite.tsx), the helper `getSpriteUrl()` falls back to an empty string `""` if all other options are missing:

```typescript
const getSpriteUrl = () => {
  if (sprites) {
    ...
    return (isShiny ? sprites.front_shiny : sprites.front_default) || url || '';
  }
  return url || '';
};
```

This passes `src=""` directly to the `<img>` tag on line 64:

```typescript
<img src={getSpriteUrl()} ... />
```

Under modern HTML specifications, setting `src=""` on an image tag prompts many browsers to download the entire current document over the network again, generating a loop of redundant requests.

#### 3. Technical Fix Blueprint
Update `getSpriteUrl` to return a fallback sprite URL (such as the standard Pokeball sprite) or allow `getSpriteUrl` to return `undefined`. In the rendering block, only mount the `<img />` if the URL is valid:

```typescript
// Recommended PokemonSprite.tsx adjustment:
const spriteUrl = getSpriteUrl();

return (
  <div className={`relative inline-block shrink-0 ${className}`}>
    {spriteUrl ? (
      <img
        src={spriteUrl}
        alt={name}
        ...
      />
    ) : (
      <div className="w-16 h-16 bg-slate-800 flex items-center justify-center rounded">
        <span>❓</span>
      </div>
    )}
  </div>
);
```

---

---

### [Bug #19] Status Immobilization & Self-Hurt Mechanics Require Manual DM Overrides

*   **Status:** `INTENDED BEHAVIOR (Closed - By Design)`
*   **Module:** Status & Condition Resolver (`TurnResolver.ts`)
*   **Severity:** None (Intentional design feature to integrate physical player-rolled dice)
*   **Priority:** None — Closed.

#### 1. Overview & Symptoms
Paralyzed Pokémon never skip turns, and confused Pokémon never hurt themselves during playback resolution, unless the DM manually checks the override boxes in the Playback HUD.

#### 2. Root Cause Analysis
Status checks in standard games carry automatic mathematical probability rules (e.g. Paralysis has a `25%` chance to immobilize). 

Inside `TurnResolver.ts`, the checks are entirely gatekept behind DM manual override key-value maps, with no default RNG roll checks:

```typescript
// Paralysis check:
else if (actor.status_conditions?.some((s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase()))) {
  if (dmOverrides[paraKey] === true) { // 100% reliant on DM checkbox override!
    isImmobilized = true;
    nextLogs.push(`⚡ ${actorLogName} is fully paralyzed!`);
  }
}
```

#### 3. Design Intent & Verification
This behavior is verified as intentional. The system is designed to allow players to roll physical dice at the table for chance-based events (e.g. paralysis, confusion acts). The DM then manually inputs the results using the playback HUD checkmarks. No automatic RNG calculations should be added to ensure tabletop alignment.

---

---

### [Bug #21] Sticky VTT Pokémon Card Hover Actions in Trainer Manager

*   **Status:** `DOCUMENTED`
*   **Module:** UI Components / Party Roster (`TrainerPartyRoster.tsx`)
*   **Severity:** Minor (Visual layout lag, breaks smooth hover-to-dismiss states)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
In the Trainer Manager panel, when the DM hover-focuses a Pokémon card, an absolute-positioned action bar containing the **"Edit"** and **"Remove"** buttons slides up into view.
However, if the DM clicks **"Edit"** to open the modal and subsequently closes/dismisses it, the action bar **remains stuck on the card screen**, even if the mouse pointer is no longer positioned over the card. The buttons will only disappear if the DM hover-focuses the card again and moves the cursor away.

#### 2. Root Cause Analysis
Inside [TrainerPartyRoster.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/TrainerPartyRoster.tsx), the sliding actions bar utilizes pure Tailwind hover pseudo-classes to drive the slide animation:
```typescript
className="... translate-y-full group-hover:translate-y-0 transition-all duration-300 ease-out"
```
When the user clicks the "Edit" button, React immediately triggers `onEditPokemon(pokemon.id)`, opening the `EditPokemonModal`. 
Because the modal overlay instantly steals focus and overlays the card, the browser's mouse tracking cycle is interrupted. The mouse pointer is conceptually separated from the card, but **no mouseleave event is registered by the DOM context**. 
Consequently, the browser continues to evaluate the card's CSS state as `:hover` after the modal closes, locking the buttons in place until a new mouse movement triggers `mouseenter` followed by a proper `mouseleave` cycle.

#### 3. Technical Fix Blueprint
Refactor `TrainerPartyRoster.tsx` to handle card hover states in React instead of relying solely on raw CSS pseudo-classes:
1.  **State Declaration:** Add a state variable to track the active hovered card ID:
    ```typescript
    const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
    ```
2.  **Mouse Events:** Bind `onMouseEnter` and `onMouseLeave` handlers to update the state:
    ```typescript
    onMouseEnter={() => {
      onHoverPokemon(pokemon.id);
      setHoveredCardId(pokemon.id);
    }}
    onMouseLeave={() => {
      onHoverPokemon(null);
      setHoveredCardId(null);
    }}
    ```
3.  **Active Action Reset:** Explicitly clear the hover state when the "Edit" button is clicked:
    ```typescript
    onClick={(e) => {
      e.stopPropagation();
      setHoveredCardId(null);
      onEditPokemon(pokemon.id);
    }}
    ```
4.  **Dynamic Action Bar Style:** Drive the translation animation using the active state comparison:
    ```typescript
    const isHovered = hoveredCardId === pokemon.id;
    ...
    className={`absolute inset-x-0 bottom-0 bg-[var(--bg-panel)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] p-2.5 flex gap-2 justify-center items-center z-30 transition-all duration-300 ease-out
      ${isHovered ? 'translate-y-0' : 'translate-y-full'}
    `}
    ```

---

---

### [Bug #30] React Fast Refresh Violations in `PokemonCombatCard.tsx` (Non-Component Exports)

*   **Status:** `DOCUMENTED`
*   **Module:** UI Components (`PokemonCombatCard.tsx`)
*   **Severity:** Minor (Breaks Vite Fast Refresh hot-reloading in dev mode)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
When developing locally using Vite, modifications inside [PokemonCombatCard.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/components/organisms/PokemonCombatCard.tsx) trigger full page reloads rather than seamless Hot Module Replacement (HMR). ESLint reports the following error:
`Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components  react-refresh/only-export-components`

#### 2. Root Cause Analysis
The file `PokemonCombatCard.tsx` exports three utility functions that are not React components:
- `toTitleCase` (line 23)
- `toDisplayName` (line 31)
- `canonicalizeStatKey` (line 100)

According to React and Vite Fast Refresh constraints, a component file should *only* export React component definitions to be safely hot-swappable in memory. Exporting raw helper functions breaks HMR boundaries.

#### 3. Technical Fix Blueprint
Extract `toTitleCase`, `toDisplayName`, and `canonicalizeStatKey` to a dedicated utility file (e.g., `src/utils/combatHelpers.ts`) and import them back into `PokemonCombatCard.tsx`.

---

---

### [Bug #31] Prefer-Const Lint Violations in Engine Modules

*   **Status:** `DOCUMENTED`
*   **Module:** Combat Engine Core (`CombatantProperties.ts`, `DamageCalculator.ts`, `MoveMechanics.test.ts`)
*   **Severity:** Minor (Code quality violation causing lint build errors)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Running the linter reports parsing/formatting errors in several core engine modules indicating variables declared with `let` that are never reassigned:
`'val' is never reassigned. Use 'const' instead  prefer-const`
`'maxHits' is never reassigned. Use 'const' instead  prefer-const`

#### 2. Root Cause Analysis
1. In [CombatantProperties.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/CombatantProperties.ts#L422), `let val` is declared but never reassigned.
2. In [DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts#L341) and [DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts#L366), `let val` is declared but never reassigned.
3. In [MoveMechanics.test.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/engine/__tests__/MoveMechanics.test.ts#L68), `let maxHits` is declared but never reassigned.

#### 3. Technical Fix Blueprint
Convert these variable declarations from `let` to `const`.

---

---

### [Bug #32] Legacy JavaScript File Parsing Failures in `old_src/`

*   **Status:** `DOCUMENTED`
*   **Module:** Build & Lint Pipeline (`old_src/`)
*   **Severity:** Minor (Causes ESLint verification checks to fail on local builds)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Running `npm run lint` or `npx eslint .` fails with syntax parsing errors inside the `old_src/` folder:
`Parsing error: Unexpected token <`

#### 2. Root Cause Analysis
The files under `old_src/` (`App.js`, `__mocks__/react-router-dom.js`, `config/gameData.js`, `index.js`) contain legacy React code using JSX syntax inside standard `.js` files. The current ESLint configuration does not support parsing JSX syntax in standard JavaScript files under the default rulesets, leading to parser errors when executing global project audits.

#### 3. Technical Fix Blueprint
Exclusion or renaming:
- Since these are legacy files, they should be either deleted entirely if no longer required, or ignored in `eslint.config.js` by adding `"old_src/**"` to the `ignores` array.

---

---

### [Bug #33] Empty Sprite URL Browser Redundant Network Requests

*   **Status:** `DOCUMENTED`
*   **Module:** UI Components (`PokemonSprite.tsx`)
*   **Severity:** Minor (Causes redundant network traffic and console warnings during runtime)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
During unit test execution and VTT playback, the console outputs warnings:
`An empty string ("") was passed to the src attribute. This may cause the browser to download the whole page again over the network. To fix this, either do not render the element at all or pass null to src instead of an empty string.`

#### 2. Root Cause Analysis
In [PokemonSprite.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/components/atoms/PokemonSprite.tsx#L30), the `getSpriteUrl` function returns an empty string `""` when the sprite object is not loaded or missing. This value is bound directly to the `<img src={getSpriteUrl()} />` tag. A blank `src` causes standard browsers to interpret it as a self-referential URL, resulting in redundant network requests for the current HTML page.

#### 3. Technical Fix Blueprint
Update [PokemonSprite.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/components/atoms/PokemonSprite.tsx) to check if `getSpriteUrl()` is falsy. If it is, pass `undefined` or `null` to the `src` attribute of the `<img>` tag, or render a fallback Pokéball placeholder icon instead of an empty string.

---

---

### [Bug #55] Non-Existent Utility Class clamp-2 in ItemCard.tsx causing Text Overflow

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Item descriptions in inventory lists overflow their bounds, throwing cards out of alignment and shifting layout grids.

#### 2. Root Cause
In [ItemCard.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/molecules/ItemCard.tsx#L56), text clamping is bound to the class `clamp-2`. This utility is non-existent in standard Tailwind, causing description text to render fully without truncation.

#### 3. Technical Fix Blueprint
Rename `clamp-2` to the standard Tailwind class `line-clamp-2` to restore correct truncation:
```diff
- <Typography variant="body" color="subtle" className="text-xs text-left clamp-2 leading-tight">
+ <Typography variant="body" color="subtle" className="text-xs text-left line-clamp-2 leading-tight">
```

---

---

### [Bug #56] Viewport-Driven Typography Scaling vs Panel Containment

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Roster card headings appear disproportionately large when rendered in narrow side drawers on wide screens.

#### 2. Root Cause
In [Typography.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/atoms/Typography.tsx), the heading variant rules use viewport width units (`vw`) for clamp scaling, ignoring parent container boundaries.

#### 3. Technical Fix Blueprint
Update typography clamp definitions to use container query width units (`cqw` instead of `vw`) so fonts scale according to their actual container size:
```diff
- h1: 'text-[clamp(1.75rem,3vw+1rem,3rem)] ...',
+ h1: 'text-[clamp(1.75rem,6cqw+0.5rem,3rem)] ...',
```

---

---

### [Bug #57] Hardcoded Color Palette in DynamicRuleBuilder.tsx (Design Token Bypass)

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
The Rule Builder blocks fail to update their colors when custom UI themes (e.g. Cinnabar Volcano, Nord) are selected, staying locked in purple and blue.

#### 2. Root Cause
In [DynamicRuleBuilder.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/DynamicRuleBuilder.tsx), rule elements use hardcoded Tailwind v3 background and text colors (e.g., `bg-purple-900/50`, `border-purple-800`), bypassing CSS custom theme tokens.

#### 3. Technical Fix Blueprint
Map background and text classes to semantic custom theme properties:
```diff
- className="w-auto h-auto py-0 bg-purple-900/50 border border-purple-800 text-purple-200 text-xs font-bold"
+ className="w-auto h-auto py-0 bg-[var(--color-primary-subtle)] border border-[var(--border-subtle)] text-[var(--color-primary-text)] text-xs font-bold"
```

---

---

### [Bug #58] Hardcoded Slot Backgrounds in PCBoxGrid.tsx (Design Token Bypass)

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Painted slots in the PC Box Grid do not change their colors when themes are modified, creating high-contrast clashes.

#### 2. Root Cause
The paintbrush color picker in `PCBoxGrid.tsx` applies hardcoded Tailwind class names (e.g. `bg-gradient-to-br from-red-950/80 to-red-900/60`), bypassing the global variables.

#### 3. Technical Fix Blueprint
Refactor color application to use semantic theme properties:
```typescript
const getSlotBgClass = () => {
  if (slotOverride) {
    const colorId = slotOverride.color;
    return `bg-[var(--color-paint-${colorId}-bg)] border-[var(--color-paint-${colorId}-border)] text-[var(--color-paint-${colorId}-text)] backdrop-blur-sm`;
  }
};
```

---

---

### [Bug #59] Unreferenced Spacing Variables in src/index.css

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Margins and spacing between elements appear inconsistent, violating visual design uniformity rules.

#### 2. Root Cause
Custom spacing variables (`--spacing-base`, `--spacing-fluid`) are defined in `src/index.css` but are bypassed throughout components in favor of raw Tailwind classes like `p-4` and `p-6`.

#### 3. Technical Fix Blueprint
Register custom spacing tokens in the Tailwind `@theme` configuration and refactor layout containers to reference the variables:
```css
@theme {
  --spacing-base: 1rem;
  --spacing-fluid: clamp(1rem, 2cqw, 2rem);
}
```

---

---

### [Bug #60] Missing Dialog Description Anchors in Modals

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Screen readers skip announcing contextual info when modal popups (such as pause-for-roll resolutions) are opened.

#### 2. Root Cause
In `Modal.tsx`, the root `<Dialog>` element has `aria-modal="true"` but lacks `aria-labelledby` or `aria-describedby` parameters to associate the title and content elements.

#### 3. Technical Fix Blueprint
Add unique IDs to the title and description elements, and link them using `aria-labelledby` and `aria-describedby` attributes on the parent `<Dialog>` element:
```diff
  <Dialog
    open={isOpen}
    onClose={onClose}
    aria-modal="true"
+   aria-labelledby={title ? titleId : undefined}
+   aria-describedby={descriptionId}
  >
```

---

---

### [Bug #61] High-Frequency Rendering Degradation on Mouse Movement in TrainerManager.tsx

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Core Architecture / Performance
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Dragging cards in the trainer manager causes CPU usage to spike, resulting in laggy movements on touch devices and low-end hardware.

#### 2. Root Cause
The `DragOverlay` component registers a `mousemove` event that writes coordinates to the Zustand store, forcing a full React virtual DOM re-render of the overlay and child components at 60fps.

#### 3. Technical Fix Blueprint
Remove mouse coordinates from Zustand. Bind the overlay to a React ref, and update its transform position directly in the DOM using a `mousemove` listener throttled with `requestAnimationFrame`:
```typescript
overlayRef.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
```

---

---

### [Bug #64] Missing Route-Level and Modal Code Splitting (Lazy Loading)

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Core Architecture / Performance
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
The landing page is slow to load initially due to large script sizes.

#### 2. Root Cause
All route pages, pages, and components are imported eagerly in `App.tsx`, compiling all modules (including heavy libraries like Firebase and Material-UI) into a single monolithic file.

#### 3. Technical Fix Blueprint
Refactor route imports to use `React.lazy` dynamic imports wrapped inside a `<Suspense>` boundary:
```typescript
const DMBattlePage = React.lazy(() => import('./pages/DMBattlePage'));
// Wrap Routes with <React.Suspense fallback={<LoadingSpinner />}>
```

---

---

### [Bug #65] Lack of React Component Memoization on Heavy Cards and Grids

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Core Architecture / Performance
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Toggling statuses or painting PC Box slot backgrounds displays visible input/render lag.

#### 2. Root Cause
Parent grids (such as PCBoxGrid) trigger full re-renders of all child components during state changes because components are not memoized and perform array searches (e.g. `allPokemon.find(...)`) inside render cycles.

#### 3. Technical Fix Blueprint
Wrap heavy cards and items with `React.memo` and pre-index lists into maps using `useMemo` to prevent redundant render passes and O(N) lookup operations.

---

---

### [Bug #66] Cumulative Layout Shift (CLS) from Dynamic Sprite and Icon Assets

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Core Architecture / Performance
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Grid structures jump and shift when cards load, leading to visual instability and cumulative layout shifts.

#### 2. Root Cause
Sprite images in `PokemonSprite.tsx` and `ItemSprite.tsx` lack fixed aspect ratios or placeholder space, collapsing to `0px` before assets load.

#### 3. Technical Fix Blueprint
Apply the `aspect-square` class to image layouts and specify a background placeholder color/skeleton during loading:
```diff
- className={`${sizes[size]} max-w-full max-h-full object-contain shrink-0 rendering-pixelated drop-shadow-sm transition-transform ${className}`}
+ className={`${sizes[size]} aspect-square max-w-full max-h-full object-contain shrink-0 rendering-pixelated bg-slate-800/10 drop-shadow-sm transition-transform ${className}`}
```

---

---

### [Bug #67] Dead UI Code / Uncontrolled Search Input in TrainerListSidebar.tsx

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Core Architecture / Performance
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Typing in the sidebar search bar does not filter the trainer list.

#### 2. Root Cause
The search input handles local state (`searchTerm`) but is not wired to the actual trainer data query or display filtering logic, rendering it visual-only and non-functional.

#### 3. Technical Fix Blueprint
Filter the trainers array using the `searchTerm` state before mapping the list:
```typescript
const filteredTrainers = trainers.filter(t => t.name.toLowerCase().includes(searchTerm.toLowerCase()));
```

---

---

### [Bug #68] Outdated esbuild Compiler Dependency (DNS Rebinding Vulnerability)

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** VTT Client / State Management
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Development servers are exposed to potential DNS rebinding attacks where malicious sites can access local assets.

#### 2. Root Cause
The project relies on an outdated version of `esbuild` (`<=0.24.2`) inside Vitest's devDependencies, which contains a known vulnerability (GHSA-67mh-4wv8-2f99).

#### 3. Technical Fix Blueprint
Upgrade the `esbuild` dependency in `package.json` to version `^0.25.0` or higher to secure the environment.

---

---

### [Bug #69] Unrestricted Firebase API Key in GCP (Missing HTTP Referrer restrictions)

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Security / Database Rules
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Publicly visible Firebase keys can be copied and abused from unauthorized origins.

#### 2. Root Cause
The Google Cloud Platform console API keys used for Firebase services have no domain referrer restrictions, allowing any external client to authenticate and make requests.

#### 3. Technical Fix Blueprint
Configure HTTP Referrer restrictions in the GCP Console to limit key usage strictly to approved domain name origins (e.g. localhost, production domain).

---

---

### [Bug #70] Divergent Double Capture Engines & Blind Species Capture Rates

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** VTT Client / State Management
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Legendary species like Mewtwo and common species both default to a base catch DC of `15` during imports.

#### 2. Root Cause
The VTT utilizes two distinct catch calculators (`catchFormula.ts` and `CatchMechanics.ts`). During PokéAPI imports, the `capture_rate` field is discarded by `PokeApiTranslator.ts`, forcing all imported species to fallback to a base capture DC.

#### 3. Technical Fix Blueprint
Consolidate the double calculators. Update the PokéAPI translator to fetch `capture_rate` and map it to a database property, scaling it to D&D DC values.

---

---

### [Bug #71] Stat Stage Bounds Clamping Safeguards missing at runtime in VTT

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Math Engine / Gameplay Mechanics
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Stat stages can exceed the -6 to +6 limits, breaking combat math.

#### 2. Root Cause
While the UI restricts stages, the core math calculators in `DamageCalculator.ts` do not validate bounds, allowing combined status conditions to push modifiers past limits.

#### 3. Technical Fix Blueprint
Implement bounds checks (`Math.max(-6, Math.min(6, stage))`) in `getEffectiveStat` to enforce limits.

---

---

### [Bug #73] Mathematical Infidelity vs D&D Dice Damage in Formulas

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** Rules Engine / Math Calculations
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Core damage or healing formulas support and evaluate D&D-style polyhedral dice rolling (`1d6`, `2d8`), which deviates from the official Pokémon stats-based mechanics.

#### 2. Root Cause
`evaluateFormula` inside `RuleEvaluator.ts` parses and evaluates random dice rolls directly inside the core calculations instead of purely relying on Pokémon level, Attack/Defense, and Move Power.

#### 3. Technical Fix Blueprint
Consolidate rolling mechanics to probability/capture/status threshold rolls (D20 DCs) and keep base combat calculations strictly aligned with official stats formulas.

---

---

### [Bug #74] Design Token Bypass in DynamicRuleBuilder UI

*   **Status:** `DOCUMENTED (Awaiting Future Fix)`
*   **Module:** UI Components
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
The dynamic rule builder fails to adjust its theme colors (e.g. Nord, Volcano) cleanly.

#### 2. Root Cause
`DynamicRuleBuilder.tsx` uses hardcoded Tailwind classes (e.g., `bg-purple-900/50`, `text-emerald-400`) instead of CSS custom properties/design tokens.

#### 3. Technical Fix Blueprint
Refactor color/background classes in `DynamicRuleBuilder.tsx` to query standard design variables (e.g. `var(--color-primary)`).

---

---

## 📂 Resolved System Bugs & Anomaly Registry

### [Bug #1] Double-Faint Switch Glitch & Erroneous Targeting Highlights

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Battle Tracker VTT / Turn Resolver Engine
*   **Severity:** Major (Blocks core combat loop in double-faint scenarios; creates misleading VTT UX)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
During a double battle encounter, when actions by Player 1 and Player 2 cause **both** opponent combatants on the field to faint in the same step/round:
1.  **Switch Failure:** The VTT Battle Tracker only prompts the DM/opponent to replace **one** of the fainted Pokémon. The second fainted Pokémon remains on the battlefield with `0 HP`, stuck in an active state, and the replacement wizard is never triggered for it.
2.  **Visual Glitch:** The newly switched-in replacement Pokémon (or the active Pokémon whose turn it is in the timeline during playback resolution) is labeled with an amber glowing **"TARGETED 🎯"** banner on its card. This is extremely misleading, as the Pokémon is not being targeted by any attack; it is simply the active combatant.

#### 2. Root Cause Analysis
Inside [TurnResolver.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/TurnResolver.ts), the engine processes turn-based combat resolution step-by-step (`resolveSingleStep`, `resolveTurn`, `resolveCleanupStep`). The logic for handling Pokémon fainting uses a single boolean and a single object parameter:

```typescript
let isFaintOccurred = false;
let faintInfo: any = null;
```

When looping over preview actions or targets, if a target faints, it updates these local variables:

```typescript
if (target.current_hp === 0) {
  nextLogs.push(`💀 ${targetLogName} fainted!`);
  isFaintOccurred = true;
  faintInfo = {
    pokemonId: target.id,
    name: targetLogName,
    side: target.side,
    ownerId: target.owner_id || ''
  };
}
```

##### The Overwrite Scenario
1. **Defeating Pokémon A:** Target A faints $\rightarrow$ `isFaintOccurred = true`, `faintInfo` is set to Target A's metadata.
2. **Defeating Pokémon B:** Target B faints in the same turn/step $\rightarrow$ `isFaintOccurred = true`, `faintInfo` is **overwritten** with Target B's metadata.
3. **Database Write:** At the end of turn resolution, the engine writes this back to Firestore:
   ```typescript
   if (isFaintOccurred && faintInfo) {
     sessionUpdates.phase = 'REPLACEMENT';
     sessionUpdates.replacement_info = faintInfo; // ONLY Target B is written!
   }
   ```
4. **UI Response:** [DMBattlePage.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/pages/DMBattlePage.tsx) checks if `session.phase === 'REPLACEMENT' && session.replacement_info` is true. It prompts for a replacement for Target B. Once Target B is replaced, the UI resets:
   ```typescript
   await updateSession(roomId, {
     replacement_info: null,
     phase: 'ACTION_SELECTION', // Or resumes cleanup
   });
   ```
   **Target A is permanently ignored** and remains fainted on the battlefield.

Furthermore, `isSelected` is calculated by combining two distinct states (Targeting Selection and Timeline Playback):
```typescript
isSelected={
  (targetingInfo.isActive && targetingInfo.selectedIds.includes(c.id)) || 
  (session.execution_phase === 'playback' && turnOrderList[session.current_turn_index || 0]?.id === c.id)
}
```
This forces active combatants during playback to display the amber "TARGETED 🎯" banner under the sprite in [PokemonCombatCard.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/PokemonCombatCard.tsx).

#### 3. Technical Fix Blueprint
1.  **Zod Schema:** Change `replacement_info` inside `sessions` from an object to an array `replacement_queue` of fainted Pokémon metadata.
2.  **TurnResolver:** Collect fainted Pokémon in an array `pendingFaints: FaintInfo[]` during step execution and write them all to `sessionUpdates.replacement_queue = [...(session.replacement_queue || []), ...pendingFaints]`.
3.  **DMBattlePage:** Fetch `replacement_queue[0]` as the current replacement target. When resolved, shift the queue (`queue.slice(1)`). If the queue is empty, exit `REPLACEMENT` phase.
4.  **Props Split:** Split `isSelected` in `PokemonCombatCard` into `isTargeted` and `isActiveCombatant`. Render `ATTACKING ⚔️` in blue for active combatants, and `TARGETED 🎯` in amber for targeting mode.

---

---

### [Bug #2] Severe Unit Test Coverage Gaps (All Core Architectural Layers)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Testing Framework / Quality Assurance
*   **Severity:** Major (Significant regressions can go undetected due to massive test gaps)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
While the existing 170 unit tests pass successfully, a comprehensive filesystem audit reveals that **over 75% of the codebase has zero test coverage**. This includes fundamental layout components, core pages, React hooks, and Redux/Zustand state slices.

#### 2. Root Cause Analysis
No test suites (`.test.ts` or `.test.tsx`) are registered for the following critical files:

##### A. Atom UI Components (`src/components/atoms/`)
Only `Button.tsx` has tests. The remaining **13 out of 14 atoms have 0% test coverage**:
*   [ ] `AlertModal.tsx`
*   [ ] `Badge.tsx`
*   [ ] `Card.tsx`
*   [ ] `ConfirmModal.tsx`
*   [ ] `Input.tsx`
*   [ ] `ItemSprite.tsx`
*   [ ] `Modal.tsx`
*   [ ] `NumberInput.tsx`
*   [ ] `PokemonSprite.tsx`
*   [ ] `ProgressBar.tsx`
*   [ ] `Select.tsx`
*   [ ] `Textarea.tsx`
*   [ ] `Typography.tsx`

##### B. Molecule UI Components (`src/components/molecules/`)
The `__tests__` directory is entirely missing. **100% of molecules have 0% test coverage**:
*   [ ] `AutocompleteInput.tsx`
*   [ ] `ConditionToggle.tsx`
*   [ ] `ItemCard.tsx`
*   [ ] `MoveButton.tsx`
*   [ ] `StatAdjustmentRow.tsx`

##### C. Organism UI Components (`src/components/organisms/`)
Only `PCBoxGrid`, `PokemonCombatCard`, and `InterceptModal` have tests. **10 out of 13 organisms have 0% test coverage**:
*   [ ] `CampaignNavigation.tsx`
*   [ ] `DynamicRuleBuilder.tsx`
*   [ ] `HoverSummarySidebar.tsx`
*   [ ] `InventoryGrid.tsx`
*   [ ] `PokemonInfoTab.tsx`
*   [ ] `PokemonMovesTab.tsx`
*   [ ] `PokemonStatsTab.tsx`
*   [ ] `TrainerListSidebar.tsx`
*   [ ] `TrainerPartyRoster.tsx`
*   [ ] `TrainerProfileHeader.tsx`
*   [ ] `EditPokemonModal/index.tsx` (Parent modal context wrapper)

##### D. React Hooks & Contexts (`src/hooks/`)
*   [ ] `useDynamicList.ts` (Handles crucial pre-seeding list subscriptions)
*   [ ] `useFirebaseSync.ts` (Underpins all real-time Firestore synchronization)

##### E. Redux & Zustand Stores (`src/store/` & `src/stores/`)
**100% of state management files have 0% test coverage**:
*   [ ] `store.ts` & `homebrewSlice.ts` & `pokeApiSlice.ts` (Redux)
*   [ ] `useAuthStore.ts` & `useDragStore.ts` & `useThemeStore.ts` (Zustand)

##### F. Critical Engine Components & Utilities (`src/engine/` & `src/utils/`)
*   [ ] `PokeApiTranslator.ts` (Translates raw PokéAPI Move meta structures into rules)
*   [ ] `pokemonUtils.ts` (Applies items and calculates give-item mutations)
*   [ ] `catchFormula.ts` (Performs all D&D catcher mechanics math)
*   [ ] `pokeApi.ts` (External caching, network fetching, and local fallbacks)
*   [ ] `CombatantProperties.ts` (Aggregates passive/active property checks)
*   [ ] `RuleInterpreter.ts` (Evaluates custom rule trigger conditions)
*   [ ] `rules/RuleDictionary.ts` (Defines custom rule builder properties)
*   [ ] `utils/constants.ts` (Declares global configuration values)

##### G. All Pages (`src/pages/`)
**100% of view pages have 0% test coverage**:
*   [ ] `DMBattlePage.tsx`
*   [ ] `TrainerBattlePage.tsx`
*   [ ] `TrainerManager.tsx`
*   [ ] `Compendium.tsx`
*   [ ] `BattleSetup.tsx`
*   [ ] `HomebrewEngine.tsx`
*   [ ] `Settings.tsx`
*   [ ] `Login.tsx`
*   [x] `ShareDetail.tsx` (deleted; replaced by `JoinCampaign.tsx`, tested)

##### H. Homebrew Templates (`src/components/templates/homebrew/`)
**100% of custom builder panels have 0% test coverage**:
*   [ ] `Armory/ArmoryDashboard.tsx` & `ItemForge.tsx`
*   [ ] `Bestiary/BestiaryDashboard.tsx` & `PokemonEditor.tsx` & the 5 Step Identity/Stats/Evolution sub-components
*   [ ] `Spellbook/SpellbookDashboard.tsx` & `AbilityForge.tsx` & `MoveForge.tsx` & `TypeForge.tsx`
*   [ ] `WorldMap/WorldMapDashboard.tsx` & `EnvironmentForge.tsx`
*   [ ] `Rulebook/RulebookDashboard.tsx` & `ConditionClinic.tsx` & `TrainerSkillTree.tsx`

##### I. Shared/Common UI Components (`src/components/common/`)
*   [ ] `ErrorBoundary.tsx`
*   [ ] `ProtectedRoute.tsx`
*   [x] `ShareButton.tsx` (now `CopyLinkButton.tsx`, tested)

##### J. Core Firebase Integration & Root Components
*   [ ] `firebase/db.ts` (Core database operations)
*   [ ] `firebase/config.ts` (Firebase connection setup)
*   [ ] `App.tsx` (App layout routing entry)
*   [ ] `main.tsx` (ReactDOM client entry)
*   [ ] `theme.ts` (Tailwind and token definitions)

#### 3. Technical Fix Blueprint
1.  **Add Testing Infrastructure:** Populate `__tests__` folders within `atoms`, `molecules`, `hooks`, `store`, `utils`, and `pages`.
2.  **Write Key Engine Tests:** Write extensive mocks for Firebase/Firestore, and write unit tests for `PokeApiTranslator.ts` and `catchFormula.ts`.
3.  **Validate Components:** Test UI component behavior, focusing on user interaction triggers (e.g. item usage in `InventoryGrid`, drag and drop in `PCBoxGrid`).

---

---

### [Bug #3] HTML Semantics & React Hydration Warnings in Modals

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** UI Components (`Modal.tsx`, `InterceptModal.tsx`, `TurnResolutionModal.tsx`)
*   **Severity:** Minor (Causes console errors and hydration warnings in testing/production logs)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
When compiling and executing unit tests for `InterceptModal` and `TurnResolutionModal`, React throws DOM nesting warnings:
`<h3> cannot contain a nested <h2>. This will cause a hydration error.`

#### 2. Root Cause Analysis
In [Modal.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/atoms/Modal.tsx), the dialog title is hardcoded to render inside a `variant="h3"` `<Typography>` tag (which defaults to an `<h3>` DOM element):

```typescript
// Modal.tsx (Line 66)
<Typography variant="h3">{title}</Typography>
```

However, when `InterceptModal` or `TurnResolutionModal` are instantiated, they pass a `<Typography>` node with an explicit header tag as the `title` prop:

```typescript
// InterceptModal.tsx
title={
  <Typography variant="h3" as="h2">
    🎲 pause-for-roll resolution
  </Typography>
}
```

This compiles to the invalid HTML node hierarchy:
`<h3><h2>🎲 pause-for-roll resolution</h2></h3>`

#### 3. Technical Fix Blueprint
Modify [Modal.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/atoms/Modal.tsx) to inspect the type of the `title` prop. If it is a React component/element, render it directly without wrapping it in a parent `<Typography>` element:

```typescript
// Recommended Modal.tsx modification:
{title && (
  <div className="modal-title-container">
    {typeof title === 'string' ? (
      <Typography variant="h3">{title}</Typography>
    ) : (
      title
    )}
  </div>
)}
```

---

---

### [Bug #4] Broken Username Uniqueness Validation (Firebase Auth Store)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Store / Authentication (`useAuthStore.ts`)
*   **Severity:** Major (Completely bypasses duplicate username validation in production)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
When a new user signs up, the system is supposed to enforce unique usernames across the campaign database. However, users can successfully sign up with duplicate usernames. This leads to duplicate entries in Firestore and conflicts when fetching trainer character sheets.

#### 2. Root Cause Analysis
Inside [useAuthStore.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/store/useAuthStore.ts), the helper function `checkUsernameExists` is defined as:

```typescript
const checkUsernameExists = async (username: string, excludeUid?: string): Promise<boolean> => {
  if (!db || Object.keys(db).length === 0 || typeof db.collection !== 'function') return false;
  try {
    const q = query(collection(db, 'users'), where('username', '==', username.toLowerCase().trim()));
    ...
```

> [!CAUTION]
> **API Mismatch:** In Firebase JS SDK v9/v10 (modular syntax used by this project), `db` (obtained via `getFirestore()`) is a standard Firestore Instance object. It **does not have a `.collection()` method**; rather, developers use the functional wrapper `collection(db, 'users')`.
> Consequently, `typeof db.collection !== 'function'` **always evaluates to `true`**, forcing the function to immediately return `false` without querying Firestore!

#### 3. Technical Fix Blueprint
Update [useAuthStore.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/store/useAuthStore.ts) to check if the database is initialized as a valid Firestore instance, rather than looking for a legacy `.collection` method:

```typescript
// Recommended Fix in useAuthStore.ts
const checkUsernameExists = async (username: string, excludeUid?: string): Promise<boolean> => {
  // Check if db is a valid object and contains necessary modular configuration
  if (!db || Object.keys(db).length === 0 || !db.type) return false; 
  try {
    const q = query(collection(db, 'users'), where('username', '==', username.toLowerCase().trim()));
    const snap = await getDocs(q);
    if (excludeUid) {
      return snap.docs.some(doc => doc.id !== excludeUid);
    }
    return !snap.empty;
  } catch (e) {
    console.warn("Firestore query failed:", e);
    return false;
  }
};
```

---

---

### [Bug #5] Ephemeral/Non-Persistent PC Box Wallpapers (Data Loss)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Roster Management (`PCBoxGrid.tsx`)
*   **Severity:** Moderate (Breaks persistent customization, resulting in user data loss)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Trainers and DMs can customize their PC Box backgrounds, borders, textures, and individual slot colors using the Wallpaper Designer and Paintbrush toolbars. However, whenever they switch tabs, navigate back to the lobby, or refresh the page, **all wallpaper designs and slot customization colors are permanently wiped out**.

#### 2. Root Cause Analysis
1.  Inside [PCBoxGrid.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/PCBoxGrid.tsx), the wallpaper configurations are stored purely in React local state:
    ```typescript
    const [boxWallpaperDesign, setBoxWallpaperDesign] = useState<WallpaperDesign>({ ... });
    ```
2.  When `handleApplyWallpaperDesign` is triggered, it calls `setBoxWallpaperDesign(tempBoxDesign)`, but **never** writes this state to Firestore.
3.  Furthermore, the Zod schema defining box structures in [schema/index.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/PCBoxGrid.tsx) does not contain a wallpaper metadata field:
    ```typescript
    export const PCBoxSchema = z.object({
      boxID: z.string(),
      boxName: z.string(),
      pokemon: z.array(z.string().nullable()).max(30),
      // MISSING: wallpaper_design: WallpaperDesignSchema
    });
    ```

#### 3. Technical Fix Blueprint
1.  **Schema Extension:** Update `PCBoxSchema` in `schema/index.ts` to include an optional `wallpaper` object field (housing color, style, texture, and slot overrides mapping).
2.  **Persistence Trigger:** Inside `handleApplyWallpaperDesign` in `PCBoxGrid.tsx`, compile the new design and invoke `onTrainerUpdate`:
    ```typescript
    const newBoxes = (trainer.pc_boxes || []).map(b => {
      if (b.boxID === currentBox.boxID) {
        return { ...b, wallpaper: tempBoxDesign };
      }
      return b;
    });
    await onTrainerUpdate({ pc_boxes: newBoxes });
    ```
3.  **Read Synchronization:** Update the `useEffect` that listens for `currentBox` changes in `PCBoxGrid.tsx` to read the wallpaper from `currentBox.wallpaper` and fall back to defaults if empty.

---

---

### [Bug #6] SPA State-Wiping Page Reloads (Trainer Manager Router)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Routing & Navigation (`TrainerManager.tsx`)
*   **Severity:** Moderate (Degrades performance, breaks React context/Zustand caching, forces network requests)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
When a DM clicks "Back to Lobby" or "Start Encounter" on the Trainer Manager page, the application experiences a visible white screen flash, sluggish layout shifts, and a duplicate Firebase auth handshake.

#### 2. Root Cause Analysis
Inside [TrainerManager.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/pages/TrainerManager.tsx), navigation is executed using standard HTML window redirect paths instead of `react-router-dom`'s Client SPA Router:

```typescript
// Line 360:
onClick={() => window.location.href = '/'}

// Line 375:
onClick={() => window.location.href = `/dm/setup/${campaign?.id || 'demo'}`}
```

This triggers a full browser reload, tearing down the active React virtual DOM, wiping out Redux slice caches, and clearing Zustand memory stores.

#### 3. Technical Fix Blueprint
Replace `window.location.href` assignments with the React Router `useNavigate` hook:

```typescript
// Recommended Fix:
import { useNavigate } from 'react-router-dom';

const TrainerManager: React.FC = () => {
  const navigate = useNavigate();
  
  // Update button click handlers:
  onClick={() => navigate('/')}
  onClick={() => navigate(`/dm/setup/${campaign?.id || 'demo'}`)}
```

---

---

### [Bug #7] Homebrew Architectural Flaw: Custom Types Cannot Have Offensive Multipliers

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Homebrew Spellbook / Math Engine (`TypeDictionary.ts`)
*   **Severity:** Moderate (Prevents proper balancing of custom homebrew types)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
When a DM designs a custom Move with a new homebrew Type (e.g. "Nuclear" or "Cosmic"), the move deals normal (1.0x) damage against all standard Pokémon types (e.g. Fire, Water), even if the DM intended it to be super-effective or not very effective.

#### 2. Root Cause Analysis
Inside [TypeDictionary.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/TypeDictionary.ts), the function `getTypeMultiplier` checks effectiveness solely by examining how the **defender's** type reacts to the attack type:

```typescript
const defenderTypeData = mergedTypes[dType];

if (defenderTypeData.immune_to.includes(attackType.toLowerCase())) {
  return 0;
} else if (defenderTypeData.weak_to.includes(attackType.toLowerCase())) {
  finalMultiplier *= 2;
} else if (defenderTypeData.resistant_to.includes(attackType.toLowerCase())) {
  finalMultiplier *= 0.5;
}
```

Because the relations are hardcoded inside the defender's fields (`weak_to` / `resistant_to` / `immune_to`) and standard types reside in a static, read-only constant `TypeEffectiveness`, a newly created homebrew type cannot inject itself into those standard types' defender arrays. It is impossible to make "Nuclear" super-effective against standard "Water" without modifying the hardcoded standard "Water" type definition!

#### 3. Technical Fix Blueprint
Refactor the TypeRelation interface to support **offensive** parameters (`strong_against`, `weak_against`, `no_effect_against`) on the attacking type:

```typescript
export interface TypeRelation {
  weak_to: string[];
  resistant_to: string[];
  immune_to: string[];
  strong_against?: string[];  // Offensive 2.0x
  weak_against?: string[];    // Offensive 0.5x
  no_effect_against?: string[]; // Offensive 0.0x
}
```

Update `getTypeMultiplier` to check both directions:
1.  If the defender's arrays list the attacker's type.
2.  If the attacker's type arrays list the defender's type.

---

---

### [Bug #8] Potential NaN Crash in Catch Mechanics Calculator

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Math / Calculations (`catchFormula.ts`)
*   **Severity:** Moderate (High risk of crashing the VTT Catch dialogue if invalid modifiers are passed)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
If a Pokémon has anomalous status conditions, level variables, or custom multipliers, clicking the "Catch" helper button can render values as `NaN` or cause the dialog to crash entirely.

#### 2. Root Cause Analysis
In [catchFormula.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/utils/catchFormula.ts), the player's catch modifier is calculated using the fourth root of the current modified catch rate (`aCurrent`):

```typescript
const currentFourthRoot = Math.pow(aCurrent / 255, 0.25);
```

> [!CAUTION]
> **Mathematical Limitation:** If `aCurrent` resolves to a negative number (e.g. from an anomalous status bonus, custom homebrew items with negative debuffs, or corrupted database stat entries), taking the fractional power `0.25` (the fourth root) of a negative number in real mathematics returns `NaN` in JavaScript. This propagates `NaN` into the `playerModifier`, crashing the component during render cycles.

#### 3. Technical Fix Blueprint
Enforce a safety floor of `0` on `aCurrent` inside [catchFormula.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/utils/catchFormula.ts) before calculating the root:

```typescript
// Recommended Fix:
const safeACurrent = Math.max(0, aCurrent);
const currentFourthRoot = Math.pow(safeACurrent / 255, 0.25);
```

---

---

### [Bug #10] Missing Campaign Permissions Database Hydration Fallback

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Sync / UI pages (`TrainerBattlePage.tsx`)
*   **Severity:** Moderate (Blocks player UI access to PC Box if campaign documents are unhydrated)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Some trainers are completely locked out of accessing the PC Box, and see the message: "PC Access Restricted: The DM has disabled box organization for this session." This occurs even if the campaign was never explicitly configured by the DM to restrict access.

#### 2. Root Cause Analysis
1.  In `TrainerBattlePage.tsx`, the campaign configuration is loaded via the `useFirebaseSync` hook:
    ```typescript
    const { data: campaign, loading: campLoading } = useFirebaseSync<Campaign>('campaigns', campaignId || '');
    ```
2.  `useFirebaseSync` streams raw Firestore document records into React state. It does not validate or hydrate them through the Zod `CampaignSchema` parser.
3.  If a campaign document was created prior to the release of the `permissions` schema feature, the `permissions` sub-document does not exist in Firestore.
4.  Consequently, `campaign?.permissions?.canOrganizeBox` evaluates to `undefined` (falsy), incorrectly locking out players despite the Zod schema specifying the default value as `true`:
    ```typescript
    permissions: z.object({
      canOrganizeBox: z.boolean().default(true)
    }).default({ canOrganizeBox: true })
    ```

#### 3. Technical Fix Blueprint
Implement a fallback check directly in `TrainerBattlePage.tsx` or run incoming sync payloads through `CampaignSchema.parse()` before committing to local state:

```typescript
// Recommended local UI fallback:
const canOrganize = campaign?.permissions?.canOrganizeBox !== false; 

// Render check:
{canOrganize ? (
  <PCBoxGrid ... />
) : (
  <Card variant="ghost">PC Access Restricted...</Card>
)}
```

---

---

### [Bug #11] Broken Level Scaling in Core Initiative and Damage Calculations

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Combat Math Engines (`InitiativeTracker.ts`, `DamageCalculator.ts`)
*   **Severity:** Critical (Renders Level Scaling entirely useless; Level 5 Pokémon possess the speed and defense of Level 100 species)
*   **Priority:** P0 (Critical) — Critical system failure, blocker, security vulnerability, or fatal crash risk.

#### 1. Overview & Symptoms
As shown in active VTT combat simulations, a **Level 5 Barraskewda is faster than a Level 100 Zygarde-Complete**, acting first in the Action Order Timeline with a Speed score of `136` (Zygarde has a Speed score of `85`). 

This violates core scaling rules: in a proper calculation, the Level 5 Barraskewda's speed should scale down to `20`, and the Level 100 Zygarde-Complete's speed should scale up to `206`. Additionally, Level 5 Pokémon take reduced damage from Level 100 attackers because their defense values are treated as if they were Level 100 species.

#### 2. Root Cause Analysis
Both [InitiativeTracker.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/InitiativeTracker.ts) and [DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts) calculate active combat stats by calling `getEffectiveStat(pokemon, statName)` inside `DamageCalculator.ts`:

```typescript
export function getEffectiveStat(
  pokemon: { base_stats: Record<string, number>; stat_stages?: Record<string, number> }, 
  statName: string, 
  state?: any
): number {
  const baseValue = pokemon.base_stats[statName] || 1;
  ...
  return Math.floor(baseValue * stageMultiplier * passiveMultiplier);
}
```

> [!CAUTION]
> **Complete Omission of Scaling:** The function `getEffectiveStat` directly loads the unscaled `base_stats` of the species (e.g. 136 for Barraskewda, 85 for Zygarde-Complete) and applies stage multipliers and passive ability factors. It **completely ignores the Pokémon's level and nature**!
>
> 1. **Initiative:** Initiative calculations use this unscaled speed directly, meaning base speed is treated as combat speed regardless of level.
> 2. **Damage Mitigation:** Standard damage calculations use the unscaled attacker base attack vs defender base defense ratio ($A / D$). Consequently, a Level 5 defender mitigates damage as if it were Level 100, bypassing all level-scaled defense growth!

#### 3. Technical Fix Blueprint
1.  **Extend Function Signature:** Modify `getEffectiveStat` to receive the combatant's `level` and `nature` (which are already defined inside the Zod `PokemonInstance` schema and present on the `Combatant` objects):
    ```typescript
    export function getEffectiveStat(
      pokemon: { 
        base_stats: Record<string, number>; 
        stat_stages?: Record<string, number>;
        level: number;
        nature?: string;
      }, 
      statName: string, 
      state?: any
    ): number
    ```
2.  **Calculate Scaled Base:** Implement the official scaled stats math matching `usePokemonStats.ts`:
    ```typescript
    const baseValue = pokemon.base_stats[statName] || 1;
    
    // Core scaled formula (Neutral, neutral IV assumption, no EVs)
    const core = Math.floor(((2 * baseValue + 31) * pokemon.level) / 100);
    const natureMult = getNatureMultiplier(pokemon.nature || 'Hardy', statName);
    const scaledBase = Math.floor((core + 5) * natureMult);
    ```
3.  **Apply Multipliers to Scaled Base:** Carry out stage modifiers and passive ability checks on `scaledBase` instead of `baseValue`:
    ```typescript
    return Math.floor(scaledBase * stageMultiplier * passiveMultiplier);
    ```

---

---

### [Bug #12] Non-Functional Weather Math in Combat Damage Calculations

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Combat Damage Calculator (`DamageCalculator.ts`)
*   **Severity:** Major (Weather remains entirely cosmetic for damage calculations)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
DMs and players can select dynamic field Weather conditions (such as Sun or Rain) from the VTT global state bar. However, during active rounds, Fire-type moves are not boosted under Sun, Water-type moves are not boosted under Rain, and Rock-type Pokémon do not receive Special Defense boosts under Sandstorms.

#### 2. Root Cause Analysis
In [DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts), the base damage multiplier handles STAB and other modifiers but features **no reference or check for field weather states**:

```typescript
// DamageCalculator.ts
const baseDamage = ((levelFactor * power * statRatio) / 50) + 2;
const finalDamage = baseDamage * stabMultiplier * typeMultiplier * otherMultipliers;
```

Additionally, `resolveCleanupStep` does not support Hail/Snow damage ticks for fainted combatants (only Sandstorm checks are processed).

#### 3. Technical Fix Blueprint
1.  **Inject Field State:** Update `calculateBaseRawDamage` to accept the `weather` string parameter from the active VTT session.
2.  **Apply Damage Factors:** Apply a `1.5x` or `0.5x` modifier based on weather conditions:
    ```typescript
    let weatherMultiplier = 1.0;
    const moveTypeLower = move.type.toLowerCase();
    const weatherLower = weather?.toLowerCase() || 'clear';

    if (weatherLower === 'sun' || weatherLower === 'sunny-day') {
      if (moveTypeLower === 'fire') weatherMultiplier = 1.5;
      else if (moveTypeLower === 'water') weatherMultiplier = 0.5;
    } else if (weatherLower === 'rain' || weatherLower === 'rain-dance') {
      if (moveTypeLower === 'water') weatherMultiplier = 1.5;
      else if (moveTypeLower === 'fire') weatherMultiplier = 0.5;
    }
    ```
3.  **Rock-Type Sandstorm Boost:** Update `getEffectiveStat` to scale Rock-type Special Defense by `1.5x` under Sandstorms.

---

---

### [Bug #13] Critical Hits Fail to Ignore Negative/Positive Stat Stages

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Action Resolution / Math Engine (`InterceptModal.tsx`, `DamageCalculator.ts`)
*   **Severity:** Moderate (Violates a core competitive strategy of Pokémon gameplay)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
When the DM resolves a turn as a "Critical Hit" in the Playback HUD, the calculator successfully applies a 1.5x multiplier. However, if the attacker is afflicted with a `-6 Attack` stage penalty or the defender possesses a `+6 Defense` stage boost, these modifiers are **still applied** to the damage, making the crit extremely weak.

#### 2. Root Cause Analysis
In standard Pokémon RPG rules, **critical hits ignore the attacker's negative stat modifications and the defender's positive stat modifications**. 

However, in [InterceptModal.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/InterceptModal.tsx) and [DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts), the base raw damage is calculated before resolving the critical hit state, which simply applies a flat post-calculation multiplier:

```typescript
// InterceptModal.tsx
const rawDmg = calculateBaseRawDamage(attacker, target, ...);
const finalDmg = activeRes === 'crit' ? Math.floor(rawDmg * 1.5) : rawDmg;
```

#### 3. Technical Fix Blueprint
1.  **Pass Crit Context:** Add an optional `isCritical?: boolean` parameter to `calculateBaseRawDamage` and `getEffectiveStat`.
2.  **Stat Modification Bypass:** Inside `getEffectiveStat`, check if `isCritical` is true:
    *   If calculating attacker's Offensive stat: ignore the stage multiplier if the stage is `< 0`.
    *   If calculating defender's Defensive stat: ignore the stage multiplier if the stage is `> 0`.

---

---

### [Bug #14] Burn Status Fails to Cut Physical Attack Stat in Half

*   **Status:** `RESOLVED (June 2026 - Rule Engine Integration)`
*   **Module:** Status & Condition Modifier (`DamageCalculator.ts`)
*   **Severity:** Major (Disables the primary combat threat/debuff of the Burned status)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
Pokémon afflicted with the "Burned" status take damage ticks at the end of each turn, but their physical attacks still deal full, un-mitigated damage to opponent targets.

#### 2. Root Cause Analysis
In standard Pokémon rules, being **Burned cuts a Pokémon's physical Attack stat in half (0.5x)**. 

Initially, the passive stat multipliers of statuses weren't evaluating correctly, and the bypass condition for abilities (like Guts) was not generalized, resulting in incorrect calculations.

#### 3. Technical Fix Blueprint
Instead of hardcoding a status check in `getEffectiveStat`, the halving behavior is handled fully dynamically by passive rules in `statuses.ts`. The burn condition is updated to verify that the target does NOT have the generic `"ignore_status_effect"` property with `status: "burn"` and `effect: "attack_penalty"`:

```json
{
  "id": "check_dynamic_property",
  "parameters": {
    "target": "self",
    "property_name": "ignore_status_effect",
    "expected_params": {
      "status": "burn",
      "effect": "attack_penalty"
    },
    "operator": "Not Equal To"
  }
}
```

Abilities like **Guts** are then configured in `abilities.ts` to grant this ignore property dynamically using `"id": "grant_engine_property"`. The condition evaluator in `RuleEvaluator.ts` was updated to support nested parameter checks (`expected_params`) within `check_dynamic_property` conditions.

---

---

### [Bug #15] Simplified Non-Standard Confusion Self-Damage Math

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Status Resolution Engine (`TurnResolver.ts`)
*   **Severity:** Moderate (Confusion self-damage is static and ignores stat builds/stages)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
When a Pokémon hurts itself in confusion during turn playback, it always takes a flat `10% Max HP` damage tick, regardless of its Attack stat, Defense stat, or active stat stages.

#### 2. Root Cause Analysis
Inside [TurnResolver.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/TurnResolver.ts)'s confusion check block, the self-injury damage is hardcoded to a flat Max HP fractional:

```typescript
// From TurnResolver.ts
const selfDmg = Math.max(1, Math.floor(actor.max_hp * 0.1));
actor.current_hp = Math.max(0, actor.current_hp - selfDmg);
```

In official rules, self-hurt is calculated as a **40-power physical typeless move** where the Pokémon physical-attacks itself.

#### 3. Technical Fix Blueprint
Refactor the confusion damage tick inside `TurnResolver.ts` to call `calculateBaseRawDamage` targeting itself as both attacker and defender, using a custom move object:

```typescript
const selfMove = { name: 'Confusion Self-Damage', category: 'physical', type: 'none', base_power: 40 };
const selfDmg = calculateBaseRawDamage(actor, actor, selfMove, 1, 1);
```

---

---

### [Bug #16] Blown-Out Accuracy & Evasion Stage Modifiers Scale

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Stat Stage Modifier Math (`DamageCalculator.ts`)
*   **Severity:** Moderate (Accuracy and Evasion modifications are heavily over-inflated)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Applying Accuracy buffs or Evasion debuffs in combat makes moves virtually guaranteed to hit or miss instantly. Modifiers are far more volatile than standard game expectations.

#### 2. Root Cause Analysis
In the base Pokémon games, standard stats (Atk, Def, Sp. Atk, Sp. Def, Spe) scale on a fractional basis of `/2` (e.g. +1 stage = `3/2 = 1.5x`). However, **Accuracy and Evasion scale on a fractional basis of `/3`** (e.g. +1 stage = `4/3 = 1.33x`).

Inside `getEffectiveStat` ([DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts)), the engine maps **all** stats (including Accuracy/Evasion) to the Atk/Def formula:

```typescript
// Standard stat formula applies to Accuracy/Evasion!
if (stage > 0) {
  stageMultiplier = (stage + 2) / 2; // +6 Stage = 4.0x multiplier! (should be 3.0x)
} else if (stage < 0) {
  stageMultiplier = 2 / (Math.abs(stage) + 2); // -6 Stage = 0.25x (should be 0.33x)
}
```

#### 3. Technical Fix Blueprint
In `getEffectiveStat`, split the multiplier formula based on the stat type:

```typescript
let stageMultiplier = 1;
const isAccEva = ['accuracy', 'evasion'].includes(statName.toLowerCase());

if (isAccEva) {
  if (stage > 0) {
    stageMultiplier = (stage + 3) / 3; // +6 = 9/3 = 3.0x
  } else if (stage < 0) {
    stageMultiplier = 3 / (Math.abs(stage) + 3); // -6 = 3/9 = 0.33x
  }
} else {
  if (stage > 0) {
    stageMultiplier = (stage + 2) / 2;
  } else if (stage < 0) {
    stageMultiplier = 2 / (Math.abs(stage) + 2);
  }
}
```

---

---

### [Bug #17] Broken Move Redirection on Target Faint (Double Battles)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Combat Timeline Resolver (`TurnResolver.ts`)
*   **Severity:** Moderate (Wastes moves and turns in 2v2 double battle staging)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
In a 2v2 double battle, if two teammates choose to target the same opponent Pokémon, and the first teammate's move faints that opponent, the second teammate's attack fails completely instead of redirecting to the surviving opponent.

#### 2. Root Cause Analysis
Inside `TurnResolver.ts`, the move executor checks if the targeted combatant is fainted. If so, it prints a move failure log and continues without resolving the damage:

```typescript
if (target && target.current_hp === 0) {
  const targetLogName = target.name || target.species_id;
  nextLogs.push(`❌ ${targetLogName} was already fainted! ${actorLogName}'s move failed.`);
}
```

#### 3. Technical Fix Blueprint
1.  **Redirection Check:** If `target.current_hp === 0`, check if there are other active combatants on the target's side:
    ```typescript
    const activeAlly = activeStates.find(c => c.side === target.side && c.id !== target.id && c.current_hp > 0);
    ```
2.  **Redirect Execution:** If an `activeAlly` exists, redirect the resolution object `res.targetId = activeAlly.id` and execute damage calculation on the new ally instead of failing.

---

---

### [Bug #18] Missing Special Move Defense Exception (Psyshock/Psystrike/Secret Sword)

*   **Status:** `RESOLVED (June 2026 - Rule Engine Defending Stat Override)`
*   **Module:** Combat Damage Calculator (`DamageCalculator.ts`)
*   **Severity:** Minor (Causes mathematically incorrect damage for unique signature moves)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Moves like *Psyshock*, *Psystrike*, and *Secret Sword* are Special moves that are supposed to target the opponent's **Physical Defense**. However, in the program, they target Special Defense, dealing significantly less damage against special walls.

#### 2. Root Cause Analysis
In [DamageCalculator.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/DamageCalculator.ts), the move category dictates the stat mappings with no support for exceptions:

```typescript
} else if (move.category === 'special') {
  attackStat = getEffectiveStat(attacker, 'special-attack');
  defenseStat = getEffectiveStat(defender, 'special-defense'); // hardcoded!
}
```

#### 3. Technical Fix Blueprint
Instead of hardcoding a list of moves, the damage calculator checks the move's rules for the `"override_defending_stat"` action:

```typescript
const overrideDefendingStatAction = rules.find(r => r.actions.some(a => a.id === 'override_defending_stat'))
  ?.actions.find(a => a.id === 'override_defending_stat');
const customDefenseStat = overrideDefendingStatAction?.parameters?.stat;
```

We then use `customDefenseStat` (defaulting to `'defense'` for physical category moves, and `'special-defense'` for special category moves) when calling `getEffectiveStat` for the defending target. Moves like *Psyshock*, *Psystrike*, and *Secret Sword* are registered under `MoveMechanics.ts` with:

```json
"psyshock": [
  {
    "event": {
      "id": "passive",
      "parameters": {}
    },
    "conditions": [],
    "actions": [
      {
        "id": "override_defending_stat",
        "parameters": {
          "stat": "defense"
        }
      }
    ]
  }
]
```

---

---

### [Bug #20] Hardcoded Same Type Attack Bonus (No Adaptability Ability Support)

*   **Status:** `RESOLVED (June 2026 - Rule Engine Integration)`
*   **Module:** Combat Damage Calculator (`DamageCalculator.ts`)
*   **Severity:** Minor (Bypasses ability synergies for species like Porygon-Z or Lucario)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Pokémon possessing the *Adaptability* ability still receive only a `1.5x` STAB multiplier on moves matching their type, instead of the official `2.0x` multiplier.

#### 2. Root Cause Analysis
Previously, the STAB multiplier check was hardcoded to 1.5.

#### 3. Technical Fix Blueprint
This was resolved dynamically using the rule engine. `getDynamicStabMultiplier` scans passive rules for any `modify_stab_multiplier` action, and `"adaptability"` was configured in `abilities.ts` to trigger this action, returning a `2.0` STAB multiplier. This is verified by unit tests in `DamageCalculator.test.ts`.

---

---

### [Bug #22] Wide-Open Firestore Database Security Rules (CRITICAL Security Vulnerability)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Firebase Configurations / Database Security
*   **Severity:** Critical (Allows total unauthenticated write/read access to all collections and data assets)
*   **Priority:** P0 (Critical) — Critical system failure, blocker, security vulnerability, or fatal crash risk.

#### 1. Overview & Symptoms
An analysis of the active Firebase project environment (`pokemon-dnd-app`) reveals that the active Firestore database security rules are completely open:
```firestore
allow read, write: if true;
```
This is a critical security vulnerability. Any external client, user, or malicious actor can bypass the web application entirely, using standard Firebase Web SDK connections to read, modify, or delete every single document in the database (including campaigns, users, sessions, trainers, and custom items), leading to complete data loss or theft.

#### 2. Root Cause Analysis
During initial setup and staging, Firestore databases default to "Test Mode" rules (which expire or stay open) to facilitate rapid prototyping. However, these rules were never updated or locked down with production security schemas or Role-Based Access Control (RBAC). Because the public Web API configurations in `config.ts` are readable by anyone viewing the SPA bundle, the open rules render the entire NoSQL data layer vulnerable to unauthorized API actions.

#### 3. Technical Fix Blueprint
Deploy a secure, role-based Firestore rules configuration that restricts document operations based on the active user's authentication and campaign authorization:
1.  **Configure `firestore.rules`:** Create a `firestore.rules` file in the project root with the following definitions:
    *   **`users` Collection:** Read allowed for authenticated users; write restricted to `request.auth.uid === userId`.
    *   **`campaigns` Collection & Subcollections:** Read allowed for DM or player IDs; write restricted to the DM (`dm_id`).
    *   **`trainers` Collection:** Read allowed for campaign participants; write restricted to DMs, or players editing their own card (where `is_dm` is false).
    *   **`sessions` Collection:** Read allowed for campaign participants; write allowed for DMs, and players restricted to updating the `queued_actions` field only (`request.resource.data.diff(resource.data).affectedKeys().hasOnly(['queued_actions'])`).
2.  **Deploy Rules:** Run the Firebase CLI deployment command:
    ```bash
    firebase deploy --only firestore:rules
    ```

---

---

### [Bug #23] Playback Faint Mid-Round Action Loss (Skipped Turns)

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Battle Tracker VTT / Turn Resolution State Machine (`DMBattlePage.tsx`)
*   **Severity:** Major (Interrupts battle rounds mid-way, silently discarding un-executed actions)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
When executing a combat round step-by-step using the VTT Playback HUD (e.g. step-by-step resolution of FIGHT actions), if any combatant faints, the session correctly enters the `REPLACEMENT` phase and prompts the DM to switch in a benched Pokémon.
However, once the DM selects a benched teammate and resolves the replacement, the battle immediately transitions back to the `ACTION_SELECTION` state, increments the round number (`round + 1`), and resets the timeline index (`current_turn_index: 0`). 
As a result, all remaining un-executed actions in the current round timeline (e.g., turns 2, 3, or 4 of the fainted round) are permanently skipped and lost.

#### 2. Root Cause Analysis
Inside `DMBattlePage.tsx`, the function `handleResolveReplacement` is responsible for committing the replacement selection back to the active combat slots list:
```typescript
    await updateSession(roomId, {
      active_pokemon_ids: nextActive,
      phase: 'ACTION_SELECTION',
      replacement_info: null,
      round: (session.round || 1) + 1,
      current_turn_index: 0
    });
```
This logic assumes that a replacement event always signifies the end of a round, which was true under the legacy bulk turn resolution engine. Under step-by-step interactive playback, a faint can occur in the middle of a round (e.g., turn 1 of 4). By unconditionally resetting `current_turn_index` to `0` and advancing the `round` field, the state machine prematurely terminates the active round playback and skips all subsequent pending actions.

#### 3. Technical Fix Blueprint
Update `handleResolveReplacement` to check if `session.execution_phase` is currently `'playback'`. If so, do not increment the round or reset the turn index. Re-enter the `'playback'` phase to continue resolving the remaining actions in the timeline:
```typescript
    const isMidPlayback = session.execution_phase === 'playback';
    
    await updateSession(roomId, {
      active_pokemon_ids: nextActive,
      phase: isMidPlayback ? 'ACTION_SELECTION' : 'ACTION_SELECTION', // phase dictates target selecting
      replacement_info: null,
      // Only advance round and reset turn index if NOT mid-playback
      round: isMidPlayback ? (session.round || 1) : (session.round || 1) + 1,
      current_turn_index: isMidPlayback ? (session.current_turn_index || 0) : 0,
      execution_phase: isMidPlayback ? 'playback' : 'planning'
    });
```

---

---

### [Bug #24] Environmental Cleanup Faint Double Round Increment

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Combat Timeline Resolver (`TurnResolver.ts` / `DMBattlePage.tsx`)
*   **Severity:** Major (Causes round tracker to skip numbers, e.g. jumping from Round 1 directly to Round 3)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
If a Pokémon faints due to turn-end environmental ticks (such as taking Sandstorm damage or Poison tick damage) during the cleanup phase (`resolveCleanupStep`), the VTT prompts for a bench replacement. When the DM resolves this replacement, the global round tracker skips a round number (e.g., jumping from Round 2 to Round 4).

#### 2. Root Cause Analysis
1. Inside `TurnResolver.ts`'s `resolveCleanupStep`, if a faint occurs, the engine compiles round-end status changes and prepares the new round state:
   ```typescript
   const sessionUpdates: any = {
     queued_actions: {},
     execution_phase: 'planning',
     phase: 'ACTION_SELECTION',
     round: (session.round || 1) + 1,
     current_turn_index: 0
   };
   ```
   If a faint is detected, it overrides the phase to `REPLACEMENT` and redirects `execution_phase` to `'playback'`:
   ```typescript
   if (isFaintOccurred && faintInfo) {
     sessionUpdates.phase = 'REPLACEMENT';
     sessionUpdates.replacement_info = faintInfo;
     sessionUpdates.execution_phase = 'playback'; 
   }
   ```
   However, the `round: (session.round || 1) + 1` key is still present in `sessionUpdates` and is immediately committed to Firestore in `handleResolveCleanupStep`. The database session round value is now incremented (e.g., round is written as `2`).
2. The VTT displays the replacement overlay. When the DM clicks to select a replacement, `handleResolveReplacement` runs. It reads the session's active database round value (which is now `2`), and increments it *again*:
   ```typescript
   round: (session.round || 1) + 1 // Evaluates to 3!
   ```
   This causes a double round increment, skipping a round number completely.

#### 3. Technical Fix Blueprint
Defer the round advancement in `resolveCleanupStep` until **after** all pending faints from the cleanup step are resolved:
1. In `TurnResolver.ts` (`resolveCleanupStep`), if `isFaintOccurred` is true, do not increment `round` or clear `queued_actions` yet. Write those parameters only when faints are absent:
   ```typescript
   if (isFaintOccurred && faintInfo) {
     sessionUpdates.phase = 'REPLACEMENT';
     sessionUpdates.replacement_info = faintInfo;
     sessionUpdates.execution_phase = 'cleanup_replacement'; // Custom phase to distinguish cleanup faints
     // Do NOT increment round or reset index yet
   } else {
     sessionUpdates.phase = 'ACTION_SELECTION';
     sessionUpdates.round = (session.round || 1) + 1;
     sessionUpdates.current_turn_index = 0;
     sessionUpdates.execution_phase = 'planning';
   }
   ```
2. In `DMBattlePage.tsx` (`handleResolveReplacement`), inspect if the fainted session was during cleanup (`session.execution_phase === 'cleanup_replacement'`). If so, execute the delayed round increment and reset:
   ```typescript
   const isCleanupReplacement = session.execution_phase === 'cleanup_replacement';
   
   await updateSession(roomId, {
     active_pokemon_ids: nextActive,
     phase: 'ACTION_SELECTION',
     replacement_info: null,
     round: isCleanupReplacement ? (session.round || 1) + 1 : (session.execution_phase === 'playback' ? (session.round || 1) : (session.round || 1) + 1),
     current_turn_index: 0,
     execution_phase: 'planning'
   });
   ```

---

---

### [Bug #25] Stale Playback History Corruption

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Playback Rollback Engine (`DMBattlePage.tsx`)
*   **Severity:** Moderate (Allows rolling back into previous round states, corrupting database synchrony)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
When a round finishes, or when bulk execution (`handleExecuteSimulatedTurn`) is triggered, the `playback_history` array is not cleared in Firestore. If the DM starts the next round and clicks the "Undo Step" button, the engine attempts to roll back active stats (HP, stages) using snapshots from the *previous* round, leading to corrupted combat logs and mismatched stats.

#### 2. Root Cause Analysis
During VTT playback, step snapshots are saved in the `playback_history` session array. However, neither `resolveTurn` (bulk execution) nor `handleResolveReplacement` (completing a round replacement) resets the `playback_history` field to `[]`. This leaves stale snapshots in the database, which can be popped by the "Undo Step" handler at the start of a new round.

#### 3. Technical Fix Blueprint
Reset the `playback_history` array to `[]` whenever starting a new round:
1. In `DMBattlePage.tsx` (`handleExecuteSimulatedTurn`), add `playback_history: []` to the database update updates block.
2. In `DMBattlePage.tsx` (`handleResolveReplacement`), reset `playback_history: []` when transitioning to the next round (i.e., when not in the middle of step-by-step playback).

---

---

### [Bug #26] Playback HUD Lockout / Hidden Preview Mode

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** UI Components / Turn Resolution Modal (`TurnResolutionModal.tsx`)
*   **Severity:** Moderate (Hides bulk execution controls, locks interface in step playback mode)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
The `TurnResolutionModal` has templates for two modes: a `'🔮 Round Turn Resolution Preview'` and a `'⚔️ Battle Round Playback HUD'`. However, when DMs open the modal in the planning phase, it displays the playback HUD layout. The global "Execute Round Actions ⚔️" button at the bottom of the modal is permanently hidden, forcing the DM to use the "Auto-Resolve" button inside the HUD panel.

#### 2. Root Cause Analysis
Inside `TurnResolutionModal.tsx`, playback mode is resolved as:
```typescript
const isPlaybackMode = currentTurnIndex !== undefined && executionPhase !== undefined;
```
Because `DMBattlePage.tsx` always passes `currentTurnIndex` (defaulting to `0`) and `executionPhase` (defaulting to `'planning'`), `isPlaybackMode` resolves to `true` during the planning phase. This hides the bulk execution button (`!isPlaybackMode`) and locks the modal's styling into playback mode before execution has started.

#### 3. Technical Fix Blueprint
Update `isPlaybackMode` inside `TurnResolutionModal.tsx` to verify that `executionPhase` is not `'planning'`:
```typescript
const isPlaybackMode = currentTurnIndex !== undefined && 
                       executionPhase !== undefined && 
                       executionPhase !== 'planning';
```
This allows the modal to render in "Preview" mode during the planning phase, showing the bulk "Execute Round Actions" button.

---

---

### [Bug #27] Move Name Replace Crash in TurnResolutionModal

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** UI Components / Action Timeline (`TurnResolutionModal.tsx`)
*   **Severity:** Major (Causes fatal white-screen crashes on VTT if switch/sandbox actions are previewed)
*   **Priority:** P0 (Critical) — Fatal UI/VTT crash that blocks execution.

#### 1. Overview & Symptoms
If a VTT round contains non-FIGHT actions (such as switching out a Pokémon) or custom actions that lack a valid move name, opening the `TurnResolutionModal` triggers a fatal JavaScript exception:
`TypeError: Cannot read properties of undefined (reading 'replace')`
This results in a blank white screen and locks the DM out of resolving the round.

#### 2. Root Cause Analysis
In `TurnResolutionModal.tsx` (line 305), the inline damage preview calculates overrides using:
```typescript
const finalDamage = dmOverrides[`willHit_${action.pokemonId}_with_${action.actionDetails.moveName.replace(/ /g, '_')}_on_${res.targetId}`] === false 
```
If the action is of type `SWITCH`, `ITEM`, or `RUN`, `action.actionDetails.moveName` is `undefined`. If a custom homebrew action lacks a move name, it is also `undefined`. Calling `.replace()` on an undefined reference causes a fatal JavaScript execution crash.

#### 3. Technical Fix Blueprint
Add optional chaining and a default fallback to the override key generation:
```typescript
const finalDamage = dmOverrides[`willHit_${action.pokemonId}_with_${(action.actionDetails?.moveName || '').replace(/ /g, '_')}_on_${res.targetId}`] === false 
```

---

---

### [Bug #28] Missing Attack Target Redirection on Switched-Out Pokémon

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** Combat Staging / Timeline Resolution (`TurnPreviewCalculator.ts` / `TurnResolver.ts`)
*   **Severity:** Major (Completely nullifies attacks targeted at switched-out slots, causing them to deal 0 damage and skip silently)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
When a player/opponent sets a Pokémon to Switch, and another Pokémon is queued to attack that target:
1. **Cosmetic Preview Error:** In the `Round Turn Resolution Preview` modal, the timeline continues to show the attack targeting the original Pokémon (e.g. "On Ampharos") instead of the newly switched-in replacement (e.g. "On Claydol"). Type effectiveness, expected damage, and passive check indicators (like *Static*) are calculated against the original, departed target.
2. **Silent Action Failure:** When the round actually resolves, the attack targeting the departed Pokémon slot executes, but resolves `0` damage and skips silently without any output or error logs because the target's ID is no longer present in the active combatants list.

#### 2. Root Cause Analysis
1. **Omission in Preview simulation:** In `TurnPreviewCalculator.ts` ([calculateTurnPreview](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/TurnPreviewCalculator.ts)), the simulation loop checks and displays switch actions but never replaces the active combatant in `simulatedCombatants` with the incoming teammate. Subsequent FIGHT actions look up target metadata using the original target's ID, calculating wrong preview damage.
2. **Missing allCombatants context:** `calculateTurnPreview` only receives `activeCombatants` as its first parameter, making it impossible to query the incoming benched Pokémon's stats (which falls back to naming it `"teammate"`).
3. **Execution Skip:** In `TurnResolver.ts` ([resolveSingleStep](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/engine/TurnResolver.ts)), once a switch executes, the old target ID is removed from `activeStates`. When the attack step executes, `findActive(res.targetId)` evaluates to `undefined`, and `if (!target || target.current_hp === 0) continue;` silently skips the attack.

#### 3. Technical Fix Blueprint
1. **Pass allCombatants:** Update `calculateTurnPreview` to accept the full combatants list from the DM Battle Page so benched Pokémon stats can be resolved.
2. **Introduce Redirect Map:** Maintain a `redirectMap: Record<string, string>` in both `TurnPreviewCalculator.ts` and `TurnResolver.ts` to map a departed Pokémon's ID to its replacement.
3. **Log Redirections:** During switch execution, write `redirectMap[actor.id] = newPokemon.id`.
4. **Resolve Targets Recursively:** When evaluating any attack targeting `targetId`, resolve it through the map:
   ```typescript
   let targetId = originalTargetId;
   while (redirectMap[targetId]) {
     targetId = redirectMap[targetId];
   }
   ```

---

---

### [Bug #29] Timeline Alignment Shift on Mid-Round Switch/Faint

*   **Status:** `RESOLVED (Integrity Verified in Codebase)`
*   **Module:** UI Components / Timeline Controller (`DMBattlePage.tsx`)
*   **Severity:** Moderate (Causes timeline active highlight indicator to shift and focus the wrong Pokémon card)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
During step-by-step playback, if a Pokémon switches out or faints mid-round, the timeline at the top of the VTT screen shifts. The orange highlighted active border jumps to highlight the **wrong Pokémon** (e.g., highlighting Corviknight when Claydol is executing its action).

#### 2. Root Cause Analysis
In [DMBattlePage.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/pages/DMBattlePage.tsx#L749), `activeTimelineList` is calculated by mapping the static round turn order against only the *currently active* Pokémon:
```typescript
  const activeTimelineList = session.execution_phase === 'playback'
    ? previewData.turnOrder.map((t: any) => activeCombatants.find(c => c.id === t.id)).filter((c): c is Combatant => c !== undefined)
    : turnOrderList;
```
When a Pokémon switches out or faints mid-round, it is removed from `activeCombatants`.
1. The `.find(...)` call returns `undefined` for that Pokémon.
2. The `.filter(c => c !== undefined)` removes it, decreasing the length of `activeTimelineList` (e.g., from 4 down to 3).
3. In the rendering loop, the active highlight check evaluates:
   ```typescript
   const isActive = i === (session.current_turn_index || 0)
   ```
   Since the timeline array shifted but `current_turn_index` still points to index `1`, the highlight moves to the *new* element at index `1` (which is the next active Pokémon, e.g. Corviknight), visually skipping the executing action (Claydol).

#### 3. Technical Fix Blueprint
Update `activeTimelineList` in `DMBattlePage.tsx` to search through the comprehensive `combatants` list (active + benched/fainted) rather than the transient `activeCombatants` list. This keeps the timeline list length constant throughout playback:
```typescript
  const activeTimelineList = session.execution_phase === 'playback'
    ? previewData.turnOrder.map((t: any) => combatants.find(c => c.id === t.id)).filter((c): c is Combatant => c !== undefined)
    : turnOrderList;
```

---

---

### [Bug #34] Shared Subscription Clash (useDynamicList listener collision across different campaign IDs)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** State Management / Firebase Integration Hooks (`useDynamicList.ts`)
*   **Severity:** Moderate (Drops real-time updates for one campaign if multiple campaigns are active or transitioned)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
If multiple components are active simultaneously with different `campaignId` parameters (or when transitioning from one campaign page to another), real-time updates on custom types, status conditions, items, environments, and hazards will stop working for some of the active hooks.

#### 2. Root Cause Analysis
In [useDynamicList.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/hooks/useDynamicList.ts), `activeSubscriptions` is declared as a single global module-level variable:
```typescript
let activeSubscriptions: {
  campaignId: string;
  unsubs: (() => void)[];
} | null = null;
```
When a hook instance runs with a new `campaignId`, the following block executes:
```typescript
if (!activeSubscriptions || activeSubscriptions.campaignId !== campaignId) {
  if (activeSubscriptions) {
    activeSubscriptions.unsubs.forEach(unsub => unsub()); // Unsubscribes the old campaign listeners!
  }
```
This forces all mounted hooks that were listening to the old campaign to have their Firestore subscriptions unilaterally cancelled, leaving them stale without updates.

#### 3. Technical Fix Blueprint
Refactor the global module-level references in [useDynamicList.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/hooks/useDynamicList.ts) to track subscriptions and reference counts *per campaign ID*:
```typescript
const activeSubscriptionsMap: Record<string, {
  refCount: number;
  unsubs: (() => void)[];
}> = {};
```
Update the hook's mount and cleanup logic to increment/decrement the `refCount` for the specific `campaignId` and unsubscribe/delete from the map only when the specific count drops to `0`.

---

---

### [Bug #35] Stale Filter Queries in `useFirebaseCollection` Hook

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Firebase Integration Hooks (`useFirebaseCollection.ts`)
*   **Severity:** Minor (Causes stale query data if filter operators change dynamically)
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
If a component updates the filter criteria operator (e.g. from checking equality `==` to inequality `!=`) dynamically, the Firestore query is not rebuilt, and stale dataset results are returned.

#### 2. Root Cause Analysis
In [useFirebaseCollection.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/hooks/useFirebaseCollection.ts#L34), the `useEffect` dependencies are declared as:
```typescript
}, [collectionName, orderByField, filter?.field, filter?.value]);
```
The operator (`filter?.operator`) is completely omitted from the dependency array. Therefore, changes to `filter.operator` do not trigger effect re-execution, resulting in the query remaining unmodified.

#### 3. Technical Fix Blueprint
Add `filter?.operator` to the `useEffect` dependency array in [useFirebaseCollection.ts](file:///c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src/hooks/useFirebaseCollection.ts#L34):
```typescript
}, [collectionName, orderByField, filter?.field, filter?.operator, filter?.value]);
```

---

---

### [Bug #37] Naked `<select>` Tags and Missing Focus Rings in `PCBoxGrid.tsx` & `DMBattlePage.tsx`

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Major
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
Dropdown elements used for custom brush selections (PC Box wallpaper customizing) and environmental properties (weather, terrain, trick room in the DM VTT panel) render as native controls without visible focus rings. Keyboard-only users traversing the pages using Tab receive no visual feedback on which control is active.

#### 2. Root Cause Analysis
In [PCBoxGrid.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/PCBoxGrid.tsx) and [DMBattlePage.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/pages/DMBattlePage.tsx), native HTML `<select>` tags are used directly with the class `focus:outline-none`. This suppresses the browser's default focus ring without providing a custom Tailwind or theme-compliant replacement focus outline, violating the **No-Naked-Buttons/Inputs Constraint** (Project Standards Sections 1, 9, and 12).

#### 3. Technical Fix Blueprint
Refactor the native `<select>` tags to utilize the project's custom `<Select>` atom (defined in `src/components/atoms/Select.tsx`) which integrates standard focus rings. Alternatively, ensure focus-visible utility classes (`focus-visible:ring-2 focus-visible:ring-primary focus:outline-none`) are applied.

---

---

### [Bug #38] Inaccessible Slide-in Action Bar in `TrainerPartyRoster.tsx` (Hover-Only Lock)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Critical
*   **Priority:** P0 (Critical) — Critical system failure, blocker, security vulnerability, or fatal crash risk.

#### 1. Overview & Symptoms
Keyboard-only users cannot access the slide-up action bar containing "Edit" and "Remove" options on roster cards. When tab-navigating, the buttons remain completely hidden off-screen under `overflow-hidden` constraints, creating "blind focus" states.

#### 2. Root Cause Analysis
In [TrainerPartyRoster.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/TrainerPartyRoster.tsx#L88), the menu overlay uses the Tailwind transition class `group-hover:translate-y-0` combined with a default state of `translate-y-full`. It lacks keyboard focus state classes (`group-focus-within` or `focus-within`) on the transition trigger, preventing the menu from sliding up when a keyboard user tabs onto the child buttons.

#### 3. Technical Fix Blueprint
Add focus-within transition triggers to the overlay class list:
```diff
- className="absolute inset-x-0 bottom-0 bg-[var(--bg-panel)]/95 ... translate-y-full group-hover:translate-y-0 transition-all duration-300 ease-out"
+ className="absolute inset-x-0 bottom-0 bg-[var(--bg-panel)]/95 ... translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 focus-within:translate-y-0 transition-all duration-300 ease-out"
```

---

---

### [Bug #39] Missing `aria-label` Attributes on Sidebar Icon Buttons

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Major
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
Screen reader users are presented with unlabelled, silent buttons when navigating sidebar list items (such as the category delete or trainer deletion trash icons).

#### 2. Root Cause Analysis
Icon-only buttons (such as the Trash2 button in `TrainerListSidebar.tsx`) display tooltips via the `title` attribute but omit `aria-label` properties. Assistive technologies cannot parse the SVG icon child nodes and often ignore hover-triggered tooltips, violating the **No Naked Icons Rule** (Project Standards Section 1 & 10).

#### 3. Technical Fix Blueprint
Add explicit `aria-label` properties to all icon-only button elements:
```diff
  <Button
    variant="danger"
    size="sm"
    className="p-1 h-auto min-h-0"
    title="Delete Category"
+   aria-label={`Delete category ${category.name}`}
    onClick={(e) => { ... }}
  >
```

---

---

### [Bug #40] Ghost Tab-Stops (Invisible Focused Controls) in `TrainerListSidebar.tsx`

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Major
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
Keyboard navigators tab into invisible interactive buttons (such as delete icons) on sidebar cards, creating confusing "ghost" focus states where the outline is completely hidden from view.

#### 2. Root Cause Analysis
In [TrainerListSidebar.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/TrainerListSidebar.tsx#L187), the Delete button is styled with `opacity-0 group-hover:opacity-100`. The element is not hidden from DOM focus mapping (`tabindex` remains active), meaning keyboard users will focus it while it remains invisible.

#### 3. Technical Fix Blueprint
Update the visibility transitions to trigger on keyboard focus state as well:
```diff
- className="opacity-0 group-hover:opacity-100 transition-opacity p-2 h-auto min-h-0"
+ className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 focus-visible:opacity-100 transition-opacity p-2 h-auto min-h-0"
```

---

---

### [Bug #41] Missing Error Boundary Safety Gates on Main Dashboards

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Major
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
A single runtime calculation error (such as a missing species translation or corrupted session status) crashes the entire application, leaving the user with a blank white screen.

#### 2. Root Cause
The primary VTT battle and campaign dashboards (`DMBattlePage.tsx`, `TrainerBattlePage.tsx`) do not implement top-level React Error Boundary wrappers, violating the "Zero White-Screens" standard (Project Standards Section 14).

#### 3. Technical Fix Blueprint
Wrap the main page exports or the route elements in the router configuration with the custom `<ErrorBoundary>` component:
```typescript
import { ErrorBoundary } from '../components/common/ErrorBoundary';

export default function DMBattlePageWithErrorBoundary() {
  return (
    <ErrorBoundary fallback={<div className="p-8 text-center bg-red-950/20 border border-red-500/30 rounded-xl m-4"><h2 className="text-xl font-bold text-red-400">Combat Dashboard Crashed</h2></div>}>
      <DMBattlePage />
    </ErrorBoundary>
  );
}
```

---

---

### [Bug #42] Banned Raw HTML Text Tags Rendering Copy (Violates "No-Raw-HTML" Rule)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Interactive screens render static copy, held items, and move properties using native `<span>` or `<p>` tags, bypassing system typographic settings and scaling.

#### 2. Root Cause
Elements inside `TrainerPartyRoster.tsx` (held items), `InterceptModal.tsx` (move names, types), and `PokemonCombatCard.tsx` (owner names, queued actions, stat values) bypass the custom `<Typography>` atomic wrapper in violation of Project Standard Section 3, resulting in inconsistent styles and bypassing the dynamic theme scaling.

#### 3. Technical Fix Blueprint
Refactor all text-containing `<span>`, `<p>`, and header tags in components to utilize the atomic `<Typography>` component with appropriate variants:
```diff
- <span className="truncate capitalize">{pokemon.held_item_id.replace(/-/g, ' ')}</span>
+ <Typography variant="caption" color="subtle" className="truncate capitalize">{pokemon.held_item_id.replace(/-/g, ' ')}</Typography>
```

---

---

### [Bug #43] Direct Usage of Banned Raw HTML `<select>` and `<input>` Elements

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Custom paint tools, sort features, and battle config setups render raw HTML form inputs, which bypass unified styling, dark mode adaptations, and focus rings.

#### 2. Root Cause
Native `<select>` and `<input>` elements are declared directly in components (such as `PCBoxGrid.tsx`, `InventoryGrid.tsx`, and `DMBattlePage.tsx`) instead of utilizing the custom `<Select>` and `<Input>` atomic wrapper components, violating Project Standards.

#### 3. Technical Fix Blueprint
Swap all native form elements with the custom `<Select>` and `<Input>` atomic wrapper atoms:
```diff
- <select value={paintColor} onChange={(e) => setPaintColor(e.target.value)} className="...">
+ <Select value={paintColor} onChange={(e) => setPaintColor(e.target.value)} className="..." fullWidth={false}>
```

---

---

### [Bug #44] Accessibility Violation: Hidden Checkbox for Shiny Toggle

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Screen-reader and keyboard users cannot toggle the Shiny status of Pokémon because the interactive toggle switch is completely ignored during keyboard tab navigation.

#### 2. Root Cause
In [EditPokemonProfile.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/modals/EditPokemonModal/EditPokemonProfile.tsx#L406), the native checkbox is styled with the Tailwind `hidden` class, removing it entirely from the accessibility tree. The visual representation uses a sibling `div` that lacks roles, focus indicators, and keyboard bindings.

#### 3. Technical Fix Blueprint
Refactor the native input to use the `sr-only` class instead of `hidden`, and use Tailwind peer focus selectors (`peer-focus-visible:ring-2`) on the visual switch layer:
```diff
    <input
      type="checkbox"
      checked={isShiny}
      onChange={(e) => setIsShiny(e.target.checked)}
-     className="hidden"
+     className="sr-only peer"
    />
-   <div className={`w-10 h-6 rounded-full relative border shrink-0 transition-all duration-300 ${isShiny ? 'bg-yellow-400 border-yellow-500/80 shadow-[0_0_8px_rgba(250,204,21,0.5)]' : 'bg-[var(--bg-raised)] border-[var(--border-subtle)]/80'}`}>
+   <div className={`w-10 h-6 rounded-full relative border shrink-0 transition-all duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--color-primary)] ${isShiny ? 'bg-yellow-400 border-yellow-500/80 shadow-[0_0_8px_rgba(250,204,21,0.5)]' : 'bg-[var(--bg-raised)] border-[var(--border-subtle)]/80'}`}>
```

---

---

### [Bug #45] Focus Containment & Spatial Dismissal in Custom Floating Layouts

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Menus like the PC Box Paintbrush or Reset Theme options stay open indefinitely unless a specific action is clicked. Keyboard navigation escapes the boundaries of the floating menus, locking focus into background elements.

#### 2. Root Cause
Floating dropdown cards in `PCBoxGrid.tsx` are rendered as simple absolute-positioned `div` layers. They lack focus containment (trapping Tab focus) and do not listen to clicks outside their container or Escape key events.

#### 3. Technical Fix Blueprint
Map floating menus to MUI `<Menu>` or `<Popover>` primitives, which handle focus trapping, spatial backdrop clicks, and Escape key dismissal natively:
```typescript
const [resetAnchorEl, setResetAnchorEl] = useState<null | HTMLElement>(null);
const showResetDropdown = Boolean(resetAnchorEl);
// Render MUI Menu bound to resetAnchorEl
```
Alternatively, integrate a transparent screen-sized backdrop wrapper to handle backdrop clicks and spatial dismissal.

---

---

### [Bug #46] Viewport-Relative Columns in TrainerPartyRoster.tsx (Container Query Gaps)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
When the trainer roster is loaded inside a narrow side panel, cards remain squeezed side-by-side, causing text overflow, cropped elements, and unclickable actions.

#### 2. Root Cause
The layout in [TrainerPartyRoster.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/TrainerPartyRoster.tsx#L61) uses viewport media query modifiers (`md:grid-cols-2`, `lg:grid-cols-3`). When the parent side panel width restricts actual layout space, the grid fails to collapse to a single column because the overall screen remains wide.

#### 3. Technical Fix Blueprint
Enable container query wrappers by adding `@container` to the parent div and refactoring grid columns to use container query breakpoints:
```diff
- className={`grid grid-cols-1 md:grid-cols-2 ${!isPlayerView ? 'lg:grid-cols-3' : ''} gap-4`}
+ className={`grid grid-cols-1 @md:grid-cols-2 ${!isPlayerView ? '@lg:grid-cols-3' : ''} gap-4`}
```

---

---

### [Bug #47] Monolithic Single-Column Layout in InventoryGrid.tsx (Container Query Gaps)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
The item inventory displays items in a single narrow column, leaving massive blank spaces on wider screens or expanded dashboards.

#### 2. Root Cause
In [InventoryGrid.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/organisms/InventoryGrid.tsx#L148), the columns are hardcoded to a static layout of `grid-cols-1`, neglecting available viewport width.

#### 3. Technical Fix Blueprint
Wrap the grid wrapper with `@container` and scale the item card layout dynamically:
```diff
- <div className="grid grid-cols-1 gap-3">
+ <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-3">
```

---

---

### [Bug #48] Hardcoded Columns in PCBoxGrid.tsx causing Slot Squishing

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
On narrow mobile screens, the PC Box slot grids compress slots down to under 35px, squishing the pixel sprite images and making slots too small to select accurately.

#### 2. Root Cause
In `PCBoxGrid.tsx`, the grid is locked to a static 6-column layout. When container bounds shrink, slots compress below acceptable targets.

#### 3. Technical Fix Blueprint
Place the 6-column grid inside an overflow-x scroll container and enforce a minimum grid width of `min-w-[320px]` to ensure individual slots are never compressed below the 44px touch threshold:
```tsx
<div className="w-full overflow-x-auto custom-scrollbar">
  <div className="grid grid-cols-6 gap-2 min-w-[320px] relative z-10">
     {/* slots */}
  </div>
</div>
```

---

---

### [Bug #49] Tiny HP Incrementor/Decrementor Touch Target Sizes

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
HP modifier buttons on combat cards are difficult to select on touch screens, often resulting in accidental clicks on the health bar or adjacent details.

#### 2. Root Cause
The adjusters in `PokemonCombatCard.tsx` are visual dots sized at `w-5 h-5` (20x20px), violating the WCAG 44x44px target standard.

#### 3. Technical Fix Blueprint
Expand the interactive hit targets without changing the visual structure by utilizing relative positioning and absolute pseudo-elements:
```diff
- className="w-5 h-5 flex items-center justify-center bg-red-950/50 ... shadow-sm"
+ className="w-5 h-5 relative flex items-center justify-center bg-red-950/50 ... shadow-sm before:content-[''] before:absolute before:-inset-3 before:cursor-pointer"
```

---

---

### [Bug #50] Microscopic Stat Stage Reset Touch Target Sizes

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Math Engine / Gameplay Mechanics
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
The small `x` icons next to stat stages (used to clear modifications) are difficult to tap on mobile devices.

#### 2. Root Cause
In `PokemonCombatCard.tsx` (line 510), the clear stat buttons are sized at `w-3 h-3` (12x12px), violating target guidelines.

#### 3. Technical Fix Blueprint
Add an absolute positioned transparent target wrapper around the button or inject pseudo-elements to expand the hit area:
```diff
- className="ml-1 hover:text-white min-w-0 p-0 h-3 w-3 flex items-center justify-center bg-transparent border-none text-current"
+ className="ml-1 hover:text-white min-w-0 p-0 h-3 w-3 relative flex items-center justify-center bg-transparent border-none text-current before:content-[''] before:absolute before:-inset-4 before:cursor-pointer"
```

---

---

### [Bug #51] Sub-Standard Touch Target Sizing in Navigation Presets & Toggles

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Interactive theme select presets in the navigation bar are too small, leading to misclicks when changing themes.

#### 2. Root Cause
Theme buttons in `CampaignNavigation.tsx` are visual circles sized at `w-4 h-4` (16x16px), violating target guidelines.

#### 3. Technical Fix Blueprint
Apply the relative container and transparent pseudo-element click targets to increase touch areas:
```diff
- className={`w-4 h-4 rounded-full ${preset.colorClass} cursor-pointer transition-all duration-300 ...`}
+ className={`w-4 h-4 rounded-full ${preset.colorClass} relative cursor-pointer transition-all duration-300 ... before:content-[''] before:absolute before:-inset-3 before:cursor-pointer`}
```

---

---

### [Bug #52] Sub-Standard Touch Target Sizing in PCBoxGrid Toolbar Custom Buttons

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Toolbar custom paint brush and configuration options are difficult to select on tablets, frequently causing users to miss the buttons.

#### 2. Root Cause
Buttons in `PCBoxGrid.tsx` use heights of `h-8` (32px) or `h-10` (40px), which fall below the 44px touch threshold.

#### 3. Technical Fix Blueprint
Inject custom padding options or use Tailwind pseudo-element extensions to expand the vertical target dimensions:
```diff
- className="h-8 px-2.5 text-xs ..."
+ className="h-8 relative px-2.5 text-xs ... before:content-[''] before:absolute before:-inset-y-2 before:left-0 before:right-0 before:cursor-pointer"
```

---

---

### [Bug #53] Micro-Sized Sidebar Category Touch Target Controls

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Category management and filter indicators in the sidebar roster fail target compliance, making roster filtering difficult on mobile.

#### 2. Root Cause
Roster controls in `TrainerListSidebar.tsx` utilize compressed margins and small icons with layout bounds under 30px.

#### 3. Technical Fix Blueprint
Adjust padding variables and wrap icon buttons in larger semantic containers that scale to a minimum of 44x44px.
```diff
- <Button variant="danger" size="sm" className="p-1 h-auto min-h-0">
+ <Button variant="danger" size="sm" className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center">
```

---

---

### [Bug #54] Below-Standard Sizing in Small Button Presets (size="sm")

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** UI Components / Styling Layer
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
The small button variant, widely used for card actions, fails to meet the 44px touch height target.

#### 2. Root Cause
In [Button.tsx](file:///c:/Users/ninja/OneDrive/Desktop/pokemon%20dnd/Pokemon%20Dnd%20Manager/pokemon-dnd-app/src/components/atoms/Button.tsx#L26), the `sm` variant styles hardcode heights of `h-[36px]` (36px).

#### 3. Technical Fix Blueprint
Increase the padding properties of `size="sm"` to scale to `h-[44px]` on touch devices, or implement cursor media queries (`@media (pointer: coarse)`) to expand sizing.

---

---

### [Bug #62] Asynchronous Firestore Subscription Memory Leak in PokemonCombatCard.tsx

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Security / Database Rules
*   **Severity:** Moderate
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Gradual performance degradation occurs on the DM Battle Page over time, accompanied by React warnings about memory leaks in unmounted components.

#### 2. Root Cause
In `PokemonCombatCard.tsx`, the listener subscription is established inside an asynchronous function. If the component unmounts before the initial async data fetch resolves, the cleanup function exits with `unsubConditions` as undefined. Once resolved, the listener registers permanently, leaking memory.

#### 3. Technical Fix Blueprint
Introduce an `isMounted` flag inside the effect, and check its status before registering the listener. If `isMounted` is false, immediately close the listener:
```typescript
useEffect(() => {
  let isMounted = true;
  const loadCampaignData = async () => {
    const customTypes = await getCustomTypesList(roomId);
    if (!isMounted) return;
    // setup onSnapshot and assign to unsubConditions
  };
  return () => {
    isMounted = false;
    if (unsubConditions) unsubConditions();
  };
}, [roomId]);
```

---

---

### [Bug #63] Dynamic Homebrew Rules Cache Memory Leak in DMBattlePage.tsx

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Core Architecture / Performance
*   **Severity:** Moderate
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Deleted homebrew rules remain active, and custom rules from previous campaigns contaminate the interface when switching campaigns.

#### 2. Root Cause
The snapshot listeners write to global singleton dictionaries (`AbilityMechanics`, etc.) but do not process document removal changes and do not purge cached keys when the component unmounts.

#### 3. Technical Fix Blueprint
Update listeners to check `snap.docChanges()` and delete removed keys. Keep track of campaign keys and delete them from the singleton dictionaries on unmount:
```typescript
if (change.type === 'removed') {
  delete AbilityMechanics[key];
} else {
  AbilityMechanics[key] = data.triggers || [];
}
```

---

---

### [Bug #72] PC Box Customization Sync Omission (PCBoxSchema & localStorage Lock)

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Database Schema / Sync
*   **Severity:** Minor
*   **Priority:** P3 (Low) — Minor aesthetic, styling, linting, or non-blocking developer DX issue.

#### 1. Overview & Symptoms
Custom wallpapers and slot styles set in `PCBoxGrid.tsx` are lost when using different browsers/devices.

#### 2. Root Cause
`PCBoxSchema` in `src/schema/index.ts` only defines `boxID`, `boxName`, and Pokémon IDs. It lacks wallpaper customization properties, forcing them to be stored in user's browser-local `localStorage` rather than syncable Firestore fields.

#### 3. Technical Fix Blueprint
Extend `PCBoxSchema` to validate color, texture, style, and slot customization parameters, and update the Firestore sync logic to persist them.

---

---

### [Bug #75] MoveDataSchema Validation Mismatch

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Compendium Schema
*   **Severity:** Major (Blocked custom moves validation and rules saving)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
MoveCompendium was rejecting custom moves because visual editor fields (`base_power` and `description`) collided with schema fields (`power` and `effect_text`), and it lacked tabletop metrics and trigger arrays.

#### 2. Resolution
Aligned `MoveDataSchema` inside `src/schema/index.ts` to include `base_power`, `description`, `tabletop_mechanics`, and `triggers`.

---

---

### [Bug #76] CustomAbilitySchema Absence

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Compendium Schema
*   **Severity:** Major (Saved abilities lacked Zod validation structures)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
DMs could save unvalidated homebrew ability payloads containing triggers, narrative override states, and passive modifiers because there was no custom ability schema validator.

#### 2. Resolution
Added `CustomAbilitySchema` to `src/schema/index.ts` validating all homebrew compendium ability attributes.

---

---

### [Bug #77] Rules Dictionary Visual Descriptors Gap

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Dynamic Rule Builder / Rules Engine
*   **Severity:** Major (Prevented visual building of 15 actions and 8 conditions)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
DMs were unable to visually build rules utilising critical actions (e.g. `change_form`, `consume_held_item`) and conditions (e.g. `check_critical`, `check_species`) because they were omitted from the visual dictionary.

#### 2. Resolution
Added 8 missing conditions and 15 missing actions to `RuleDictionary.ts` allowing complete visual composition.

---

---

### [Bug #78] Event Parameter Trigger Runtime Omissions

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Rules Engine
*   **Severity:** Major (Homebrew event triggers fired regardless of specialization parameters)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
Rules specifying secondary triggers (like physical-only hit checks) executed blindly for special moves.

#### 2. Resolution
Implemented parameter verification (`checkEventParameters`) inside `RuleEvaluator.ts` and `RuleInterpreter.ts` to validate attributes (e.g. `move_type`, `damage_type`, `threshold`).

---

---

### [Bug #79] Hardcoded Gameplay Mechanic Overrides

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Battle Engine
*   **Severity:** Major (Contrary, Simple, Defiant, Competitive, Berserk, Anger Shell, Cramorant, Eiscue were hardcoded overrides)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
The battle engine bypassed rule evaluations in favor of hardcoded string checks, blocking modular homebrew scaling.

#### 2. Resolution
*   De-hardcoded Contrary, Simple, Defiant, Competitive, Berserk, Anger Shell, Cramorant Gulp Missile, Eiscue Ice Face, and White Herb.
*   Ported all logic to use generic, rules-engine driven passive properties (e.g., `invert_stat_changes`, `double_stat_changes`, `ice_face_active`, `gulp_missile_active`) and dynamic HP milestones.

---

---

### [Bug #80] Type Effectiveness Threading & Double-Dipping

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Turn Resolver / Damage Calculator
*   **Severity:** Major (Type double-dipping caused 4x damage; custom types ignored in calculations)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
*   Type calculations double-applied offensive and defensive traits, amplifying custom multipliers.
*   Campaign-specific types (e.g. Cyber, Nuclear) defaulted to neutral damage because custom types were omitted in resolver loops.

#### 2. Resolution
*   Refactored `getTypeMultiplier` to prevent double-dipping.
*   Threaded `customTypes` through all combatant calculation pathways in `TurnResolver.ts` and `TurnPreviewCalculator.ts`.

---

---

### [Bug #81] Ability Forge Ghost Fields

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Forge UI
*   **Severity:** Moderate (Narrative and passive modifier settings invisible in UI)
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Narrative checkboxes and passive modifier input fields were defined in state but never rendered.

#### 2. Resolution
Added full visual form inputs for these fields in `AbilityForge.tsx`, mapping saving states to conforming arrays.

---

---

### [Bug #82] Inconsistent ItemDataSchema Trigger Defaults

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Compendium Schema
*   **Severity:** Moderate
*   **Priority:** P2 (Medium) — Moderate logic edge case or UX issue with manual workaround/fallback.

#### 1. Overview & Symptoms
Item compendium schema marked `triggers` and `modifiers` optional, causing runtime initialization warnings.

#### 2. Resolution
Updated `ItemDataSchema` to default to empty arrays/objects.

---

---

### [Bug #83] Monolithic UI Pages, Logic Engines, and Folder Structure Inconsistencies

*   **Status:** `RESOLVED (June 2026)`
*   **Module:** Core Architecture / Code Organization
*   **Severity:** Major (Significant technical debt, hampers testing, increases code coupling)
*   **Priority:** P1 (High) — Major functional deviation, core gameplay issue, or key standards violation.

#### 1. Overview & Symptoms
The codebase contains several monolithic files that combine too many responsibilities (UI layouts, forms, Firestore snapshot streams, action parsing, etc.), violating the Single Responsibility Principle:
1. `DMBattlePage.tsx` (1,653 lines) handles VTT setup, logs, calculations, and Catch Assist modals.
2. `Compendium.tsx` (1,433 lines) embeds lists, calculator tables, and filters for all tabs.
3. `PCBoxGrid.tsx` (1,358 lines) manages both the grid display, slot actions, and paintbrush toolbars.
4. `TurnResolver.ts` (3,028 lines) handles turn start rules, move execution mechanics, recoil calculations, and end-of-round cleanups.

Additionally, store files are split inconsistently across `src/store/` and `src/stores/`, dividing Redux and Zustand stores into separate root folders.

#### 2. Root Cause Analysis
No clear boundaries were established between:
*   Static configurations (such as standard Pokemon type lists) and UI layout components.
*   Data synchronization logic (Firestore snapshots) and page controller hooks.
*   Specialized gameplay steps (turn resolution moves vs. status ticks) and orchestration engines.

#### 3. Technical Fix Blueprint
1.  **Refactor TurnResolver:** Split into `TurnImmobilization.ts`, `TurnMoveExecutor.ts`, and `TurnCleanup.ts` under `src/engine/turn/`, leaving `TurnResolver.ts` as an orchestrator.
2.  **Modularize Pages:** Move tab contents, catch assistants, and paintbrush toolbars out into discrete molecule/organism files.
3.  **Consolidate Stores:** Relocate all stores under `src/store/` split into `src/store/redux/` and `src/store/zustand/` folders.

#### 4. Resolution
1. Consolidated Redux and Zustand store directories under `src/store/redux/` and `src/store/zustand/`, updating all file imports and deleting the empty `src/stores/` folder.
2. Refactored the monolithic `TurnResolver.ts` engine into four modular helpers (`TurnImmobilization.ts`, `TurnMoveExecutor.ts`, `TurnCleanup.ts`, and `TurnShared.ts`) under `src/engine/turn/`.
3. Modularized the Compendium views into tab-panel components under `src/components/organisms/compendium/` and moved static structures to `src/constants/compendium.ts`.
4. Decomposed `DMBattlePage.tsx` using the `useHomebrewSync.ts` hook, `CatchAssistantModal.tsx`, and `BattleActionLog.tsx`.
5. Moved PC Box Grid paintbrush tools to `PCBoxPaintbrushToolbar.tsx`.

---

## 🛠️ Summary of Accomplishments & Architectural Smells

### 1. Dual State Management Libraries
*   **Smell:** The application mixes **Zustand** (for Auth, Drag-and-Drop, and Theme stores) and **Redux Toolkit** (for Move/Item caches and Homebrew stores) in the same frontend architecture.
*   **Implication:** This divides the application state into two isolated systems, making debugging, global actions rollback (e.g., undo stacks), and synchronization unnecessarily complex.
*   **Recommendation:** Align on a single state management engine (Zustand is highly recommended for lightweight, performant interactive VTT flows).

### 2. High-Frequency Zustand Updates
*   **Smell:** Inside `TrainerManager.tsx`, the `DragOverlay` component registers a `mousemove` listener that triggers a Zustand state update (`setMousePos`) on every single pixel movement.
*   **Implication:** This forces multiple React virtual DOM reconciliations and re-renders per frame, causing potential UI lag and framerate drops on mobile/low-end systems.
*   **Recommendation:** Move drag offsets to direct CSS custom properties or manual DOM style refs using a React ref and `requestAnimationFrame`, bypassing the React state lifecycle entirely for mouse positioning.