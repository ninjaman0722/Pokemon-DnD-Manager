# Execution Plan: Resolve Coding Standards Violations

## 1. Initial Assessment
We will run an explorer agent to analyze the current validation_report.txt and extract all standard violations, categorized by type (auto-fixable vs. manual).

## 2. Auto-Fix Extensions
We will extend `scripts/validate_standards.cjs` auto-fix capabilities to cover:
- Hardcoded hex colors (e.g. converting `!text-[#052e16]` or similar into standard class names or theme vars).
- Static colors (e.g. `text-yellow-400` to theme variables, or other simple mapping).
- Arbitrary box shadows (e.g. converting `shadow-[0_0_20px_var(--color-primary)]` to standard card/glass shadows or theme shadows).
- Let's analyze what specific patterns in the validation report are recurring and safe to automate, and then write/extend the script.

## 3. Manual Refactoring
We will delegate manual refactoring of complex standard violations to a worker agent. The worker will:
- Wrap raw HTML text nodes/tags in `<Typography>` components (like `<span>` tags, `<div>` with raw text).
- Add granular selectors to Zustand hook calls (e.g. `const { activeBattleId } = usePokemonStore()` to `const activeBattleId = usePokemonStore(state => state.activeBattleId)`).
- Replace raw inputs/selects with custom atomic wrapper components (`<Select>`, `<Input>`, etc.).
- Modal Exit Protocol and missing `onClose` attributes on Dialog/Modal.
- Verify other errors from the validation report.

## 4. Verification & Validation
- Run the auto-fix script: `node scripts/validate_standards.cjs --all --fix`.
- Run the linter: `node scripts/validate_standards.cjs --all`.
- Validate that it compiles successfully: `npm run build`.
- Validate that standard unit and E2E tests pass.

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | Assessment | Explorer parses all violations and identifies target components | None | DONE |
| 2 | Auto-fix Extension | Worker modifies scripts/validate_standards.cjs to automate safe fixes | Assessment | DONE |
| 3 | Manual Refactoring | Worker modifies components to resolve complex standard violations | Auto-fix Extension | DONE |
| 4 | Verification | Run full validation check, linting, build, and tests | Manual Refactoring | DONE |
