## 2026-07-04T23:30:33-05:00

You are the Worker. Your working directory is c:\Users\ninja\OneDrive\Desktop\pokemon dnd\Pokemon Dnd Manager\pokemon-dnd-app\.agents\worker_remediation.
Your objective is to resolve standard violations in the codebase by following these steps:

1. Apply the patch at c:\Users\ninja\OneDrive\Desktop\pokemon dnd\Pokemon Dnd Manager\pokemon-dnd-app\.agents\explorer_assessment\validate_standards.patch to scripts/validate_standards.cjs. You can do this by executing a git apply command or editing scripts/validate_standards.cjs directly.
2. Run the linter in auto-fix mode: node scripts/validate_standards.cjs --all --fix.
3. Run the linter again: node scripts/validate_standards.cjs --all. Note the remaining errors in scripts/validation_report.txt.
4. Manually refactor the remaining standard violations that are classified as errors (warning level violations are optional but errors are blocking). Pay close attention to:
   - ZUSTAND_SELECTOR violations: Modify hook calls like `usePokemonStore()` or other stores to use granular selectors, e.g. `usePokemonStore(state => state.foo)`. Remember not to destructure the entire store directly (no `const { foo } = usePokemonStore()`).
   - RAW_TEXT_TAG and RAW_DIV_TEXT violations: Wrap raw HTML text in <Typography> components.
   - RAW_INPUT_TAG violations: Replace raw inputs/selects/textareas with the custom atomic wrapper components: `<Input>`, `<Select>`, `<Textarea>`, `<NumberInput>`.
   - HEX_COLOR and HARDCODED_SHADOW violations: Replace with semantic color variables/theme shadows or standard MUI colors.
   - Any other errors listed in the validation report.
5. Verify your changes by running:
   - node scripts/validate_standards.cjs --all (must report 0 errors)
   - npm run build (must compile successfully)
   - npm run lint (if applicable, or run test suites)
6. Write a handoff report in c:\Users\ninja\OneDrive\Desktop\pokemon dnd\Pokemon Dnd Manager\pokemon-dnd-app\.agents\worker_remediation\handoff.md documenting the files you changed, the commands you ran, and the build/test results.
7. Send a message to the orchestrator (conversation ID: 496c3b68-ea17-4b14-9943-9b50c7ac3c4d) reporting completion and the absolute path of your handoff.md.

MANDATORY INTEGRITY WARNING:
> DO NOT CHEAT. All implementations must be genuine. DO NOT
> hardcode test results, create dummy/facade implementations, or
> circumvent the intended task. A Forensic Auditor will independently
> verify your work. Integrity violations WILL be detected and your
> work WILL be rejected.
