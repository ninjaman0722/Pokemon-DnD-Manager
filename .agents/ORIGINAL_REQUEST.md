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
