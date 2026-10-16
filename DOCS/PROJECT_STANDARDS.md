# Project Standards

The rules for this codebase. Each one is either true of the code today, or marked **(target)**: a deliberate decision the code doesn't meet yet. If a rule here and the code disagree, fix one of them; don't leave both.

**Guiding principle:** it should work well and look good, on desktop and on phones at the table. Do that with the simplest code that does the job. No abstractions, libraries, or patterns added "for later".

## 1. Chance comes from the table, not the program

This app is a 1:1 Pokémon battle simulator played at a table. Every chance-based event (accuracy, crits, secondary effects, ability and item triggers, status checks, capture, random picks such as Trace or forced switches) is rolled by the players with real dice.

- The program never rolls. It asks **"Roll for <event>"** and applies the answer the DM enters.
- No `Math.random()` in battle code (`src/engine/`, battle pages). Every chance event goes through the shared roll prompt (`rollFor` in `src/engine/rolls.ts`); there are 0 `Math.random()` calls in battle code, and `rolls.test.ts` checks a full turn never calls it.
- An unanswered roll blocks turn execution. It never defaults to a hidden roll. (The turn preview is a dry run of the resolver, `previewTurn`, so it lists exactly the rolls the turn will ask for.)
- Deterministic maths (damage, stat scaling, stages, type effectiveness) uses the official formulas. No D&D dice notation (`1d6`) anywhere, homebrew included: a saved formula containing it evaluates to 0 with a console warning.

Randomness when *creating* a Pokémon (nature, gender, shiny, starting moves) is generation, not a battle roll, and is allowed.

## 2. Official mechanics and homebrew parity

- Mechanics follow the official games. **Pokémon Showdown is the reference** (a local clone at `~/Projects/reference/pokemon-showdown`; see `DOCS/SHOWDOWN_REFERENCE.md`). Before you add or change a mechanic, read its Showdown implementation, every handler and not just the headline effect. Cite the Showdown source in the commit message and test name. Never work from memory, and never from an AI's recollection. `DOCS/*_reference.json` lists what exists; Showdown says how it works.
- An item leaves `DOCS/*_backlog.json` only when a passing test covers it.
- Homebrew is co-equal: never hardcode lists of official ability or item IDs in rules or calculations. Use helpers that read both the official ID and the homebrew properties. When you add a test for an official ability, add the same test for a homebrew ability built from rule properties.
- Group lists (sound moves, powder moves, and so on) live in data files such as `src/engine/data/moveGroups.json`, not inline.

## 3. Security

- `firestore.rules` is the only real protection. There is no backend: anyone signed in can call Firestore directly with any data. Role checks in the UI (`isDM`, `ProtectedRoute`, `canOrganizeBox`) are cosmetic.
- A new collection, a new writable field, or a new player-side write needs a rule and a case in `rules-tests/firestore.rules.test.mjs`. That means one case showing the legit flow works and one showing the abuse fails.
- Treat stored data as untrusted, even when TypeScript says `number`. Coerce with `Number()` and check `Number.isFinite` before maths. Never let stored strings reach `new Function`, `eval`, URLs, or CSS.
- No secrets in the repo. Firebase web config comes from `VITE_FIREBASE_*` in `.env.local`, which is gitignored.

## 4. Engine code

- Game maths lives in `src/engine/` or `src/utils/`, never inline in JSX.
- Every formula in `src/engine/` has a unit test covering normal, boundary, and extreme inputs.
- Clamp results to valid ranges: HP never below 0, stats never negative.
- When events can happen in parallel (several faints in one turn, several triggers), store them as queue arrays (for example `replacement_queue`), never as a single value that the next event overwrites.

## 5. Firebase in React

- Every `onSnapshot` listener returns its unsubscribe from the `useEffect` cleanup.
- Hooks that write into shared registries (`useHomebrewSync` → `AbilityMechanics`, etc.) remove the keys they added on cleanup or room switch.
- Data-hook dependency arrays include every query parameter (field, operator, value).

## 6. UI

- **Folders:** `components/atoms` (no domain state), `molecules`, `organisms` (may use stores and Firebase), `common`. Routed screens live in `pages/`; the homebrew editors (which write Firestore) live in `pages/homebrew/`.
- **Inputs and text:** use the atom wrappers (`Input`, `Select`, `NumberInput`, `Textarea`, `Checkbox`, `Slider`, `Typography`), not raw `<input>`, `<select>`, MUI controls imported directly, or text in bare `<p>`/`<span>`. This applies to new code; older violations are tracked by `validate-standards`.
- **Modals** use the `Modal` atom, which gives three exits: close button, Escape, and backdrop click. Icon-only buttons need an `aria-label`.
- **Alerts, confirms and prompts** go through `showAlert` / `showConfirm` / `showPrompt` from `store/zustand/useDialogStore` (rendered once by `DialogHost` in `App.tsx`). Never use native `alert()`/`confirm()`/`prompt()` or keep per-page dialog state. Short success notices use the `Toast` molecule.
- **Homebrew editors** that list, clone, save and delete one kind of entry use `useHomebrewWorkspace` + the `HomebrewWorkspace` organism and supply only their form.
- **Touch targets** are at least 44×44px on mobile, especially HP +/−, status checkboxes, stage resets, and roll answers.
- **Contrast** meets WCAG AA: 4.5:1 for normal text, 3:1 for large text and UI controls, in every theme and in both light and dark mode.
- **Colours** come from theme variables (`var(--…)`, tokens in `src/index.css`), not raw hex or Tailwind's own palette (`text-amber-400`), so themes keep working. For accent hues use the app palette in `index.css` `@theme` (`text-highlight-400`, `bg-ember-500/20`, `from-alert-600`: amber -> highlight, yellow -> star, orange -> ember, red -> alert, ...); add a shade there if you need one. Exceptions: the default colour a DM starts from in a colour picker (`ConditionClinic` `#ef4444`, `TypeForge` `#ffffff`) is data the DM edits and saves, not theme, and a hashed `hsl()` for a custom type with no saved colour.
- **Sprites** use pixelated rendering and an `<img onError>` fallback.
- **Geometry** (shadow, radius, spacing, type size, control height) comes from the tokens in `src/index.css` and the atoms that use them (`DOCS/design/SYSTEM.md`): cards are flat (no shadow), only overlays use `shadow-pop` / `shadow-overlay`, radii are `rounded-chip|control|card|overlay`. No decorative accent bars, coloured left/top edges or gradient text. Type pills are only the `TypeBadge` atom.
- **Type:** one sans stack (Inter, self-hosted) everywhere. `font-mono` (Fira Code) is only for strings someone copies or types back: room/campaign IDs, formula and rule code, error IDs. Numbers people read at a glance (Lv, HP, stats, PP, ₽, damage, round) use `tabular-nums` in the sans. Raw data shown as a label (natures, abilities, items, slugs) goes through `displayName()` from `utils/slug.ts` ("miracle-seed" -> "Miracle Seed"), not CSS `capitalize`. Shared components follow this; older pages are migrated as they are touched.
- **Design-token ratchet:** `npm run lint` runs `scripts/check-design-tokens.mjs`, which counts ad-hoc `shadow-*`, `rounded-*`, `border-[tblr]-[2-8]`, `bg-gradient-to-`, `text-[Npx]`, `tracking-wide*` and `backdrop-blur` classes in `src/**/*.tsx` outside `components/atoms` and tests. It fails when any file goes above its count in `scripts/design-tokens-baseline.json` (a new file is allowed 0). After a cleanup, run `node scripts/check-design-tokens.mjs --update` and commit the lower baseline, so the count only goes down.

## 7. State

- Zustand (`src/store/zustand`: auth, drag, theme) holds UI and session state. Always use a selector (`useThemeStore(s => s.mode)`), never the whole store.
- Firestore is the source of truth for anything permanent. Read it with `onSnapshot` listeners in hooks (`useFirebaseSync`, `useFirebaseCollection`, `useHomebrewSync`, `useDynamicList`) or the helpers in `src/firebase/db.ts`.
- PokéAPI responses are cached by URL in a module-level cache in `src/utils/pokeApi/cache.ts` (`fetchCached`); custom Pokémon lists are cached per campaign there too.
- There is no Redux. Don't add another state library.

## 8. Types

- Avoid `any` and `@ts-ignore` in new or touched code (about 1,380 `any`s in type positions outside tests in Oct 2026; don't add to them).

## 9. Before you push

```bash
npm run build                      # type-check + bundle
npx vitest run --project app       # unit tests
npm run test:rules                 # Firestore rules (needs Java: `mise exec java@temurin-21 -- npm run test:rules`)
```

- Known baseline: `useThemeStore` and `storybook-runner` tests fail on Node 26 / without a browser. Anything else failing is new.
- `npm run lint` runs ESLint (warnings exist; don't add new ones), `validate-standards` and the design-token ratchet. The latter only checks files you name (`node scripts/validate_standards.cjs src/path/File.tsx`, or `--all`). Don't use `--fix` on files you haven't read: it rewrites source and leaves `.bak` files.
- The `.git/hooks/pre-push` hook runs build + lint.
