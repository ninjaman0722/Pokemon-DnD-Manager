# Original User Request

## Initial Request — 2026-07-05T04:26:43Z

Analyze the validation report at c:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/scripts/validation_report.txt and resolve standard violations in the codebase, either by implementing safe auto-fix scripts or by performing manual code refactoring.

Working directory: c:\Users\ninja\OneDrive\Desktop\pokemon dnd\Pokemon Dnd Manager\pokemon-dnd-app
Integrity mode: development

## Requirements

### R1. Implement Safe Auto-Fix Scripts
Extend the auto-fix scripts in validate_standards.cjs for simple patterns (such as static colors, hex colors, shadows) where safe replacements are predictable.

### R2. Manually Refactor Complex Violations
Manually edit TSX files to resolve complex violations:
*   Add granular selectors to Zustand hook calls (e.g. `usePokemonStore(state => state.foo)` instead of `usePokemonStore()`).
*   Wrap raw HTML text nodes/tags in `<Typography>` components.
*   Replace raw inputs/selects with custom atomic wrapper components.
*   Structure nested elements and forms properly.

### R3. Maintain Compilation and App Integrity
Ensure all code edits preserve app functionality, grid layouts, and compile cleanly with zero compiler or bundler errors.

## Acceptance Criteria

### Linter Cleanliness
- Running `node scripts/validate_standards.cjs --all` reports 0 errors remaining (or only approved exceptions).
- No regressions or layout breaking modifications are introduced to VTT interfaces.

### Compilation
- Running `npm run build` succeeds with zero TypeScript or Vite errors.

## Follow-up — 2026-07-05T17:08:33Z

Redesign the campaign Compendium page from the ground up to serve as a comprehensive "Mega-Dex" information hub inspired by the Android app "DataDex", incorporating expanded campaign moderation features powered by PokéAPI data.

Working directory: C:/Users/ninja/OneDrive/Desktop/pokemon dnd/Pokemon Dnd Manager/pokemon-dnd-app/src
Integrity mode: development

## Requirements

### R1. DataDex-inspired Mega-Dex UI Redesign
A completely overhauled, highly visual Compendium dashboard featuring comprehensive tabs for Pokémon, items, moves, abilities, type matchups, and weather. The layout must feel like a modern, information-rich Pokédex application adapting to active app themes.

### R2. Detailed Sub-routes or Full-Screen Panels
Instead of a basic side drawer, clicking on a Pokémon, move, or item must navigate the user to a dedicated full-screen details view or a sub-route containing rich structured details:
- **Pokémon Details:** Detailed Info tab (Height/Weight, Stats displayed as colorful progress bars), Evolution chain mapping (visual flow of evolutions), and Move Learnsets (ordered list of moves learned by level, TM, or tutor).
- **Move/Item/Ability Details:** Dedicated, detailed descriptions, tabletop stats, and related interactions.

### R3. Interactive Type Matchup Calculator
An interactive tool allowing players to select types and analyze defensive and offensive effectiveness multipliers in a grid/matrix view.

### R4. Compare Pokémon Tool
A side-by-side comparison page or mode that allows comparing the base stats, typing, and details of two chosen Pokémon.

### R5. Expanded DM Campaign Moderation Controls
DMs must have fine-grained control over campaign content, backed by PokéAPI data hooks:
- **Wild Spawn Rarity:** DMs can tag Pokémon with availability tiers (Common, Uncommon, Rare, Epic, Legendary) for future spawn tables. This does NOT alter the base catch rates or Catch DC.
- **Automatic Biome/Habitat Tagging:** Fetch the official `habitat` field from the PokéAPI species endpoint (e.g. forest, mountain, cave) to automatically categorize Pokémon into biomes, with DM ability to override.
- **Item Economics:** Fetch the official `cost` property from the PokéAPI item endpoint. DMs can override the cost or set shop availability (e.g. Purchasable, Loot-Only, Unobtainable).
- **Move Restraints:** DMs can restrict specific moves globally or flag them as "Requires Special Training" (e.g. Self-Destruct, Teleport) rather than banning the entire Pokémon.
- **Campaign Blacklist:** DMs can still toggle "Ban on Team" and "Ban in Wild" states directly from the listings. Restricted items must display as grayed-out or blocked for players.
- **Moderation Panel Drawer:** A centralized list of all overrides, rarity tags, shop price modifications, and banned moves.

### R6. Automated Tests
Update the test suites in `src/pages/__tests__/` to test the new Compendium component behavior, tabs, and details pages, ensuring all tests pass successfully.

## Acceptance Criteria

### Visuals & Layout
- [ ] Compendium styling uses the custom atomic design system components (`Card`, `Typography`, `Badge`, `Button`, `Input`) and global CSS variables for theme safety.
- [ ] Pokémon details view displays base stats as styled progress bars.
- [ ] Pokémon details view displays a visual evolution flow chart.
- [ ] Pokémon details view lists move learnsets categorized by level, TM, and tutor.

### Tools & Interactive Views
- [ ] Interactive type calculator displays a grid of type effectiveness values (e.g. 2x, 0.5x, 0x) depending on input.
- [ ] Compare Pokémon tool permits choosing two species and displays their stats side-by-side.

### Campaign Controls
- [ ] Modifying rarity, item costs, biome overrides, or move restrictions updates campaign configuration in Firestore.
- [ ] A Moderation Panel button is visible only to DMs and opens a summary listing all blocked content, price overrides, and custom restrictions with the ability to edit or remove them.

### Verification
- [ ] Run `npm run build` and `npm run lint` and verify they complete with zero errors.
- [ ] Vitest unit tests in `src/pages/__tests__/Compendium.test.tsx` cover the new routes/views and run successfully.

