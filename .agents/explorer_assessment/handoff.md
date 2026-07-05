# Handoff Report — Standards Compliance Assessment

## 1. Observation
We analyzed the linter validation report located at `scripts/validation_report.txt`. The linter checked 88 files and reported a total of 1145 standards violations.

We ran a parsing script on the report and grouped all 1145 violations by their type:
- **STATIC_COLOR_CLASS**: 275 occurrences
- **TS_ESCAPE_ANY**: 256 occurrences
- **RAW_TEXT_TAG**: 185 occurrences
- **STATIC_BRAND_COLOR**: 176 occurrences
- **HARDCODED_SHADOW**: 98 occurrences
- **LAYOUT_HARDCODED_PIXELS**: 73 occurrences
- **RAW_DIV_TEXT**: 13 occurrences
- **NESTED_TYPOGRAPHY**: 13 occurrences
- **HEX_COLOR**: 10 occurrences
- **RAW_BOX_SHADOW**: 9 occurrences
- **REACT_19_PATTERNS**: 6 occurrences
- **CUSTOM_MODAL_A11Y**: 6 occurrences
- **LARGE_STYLE_OBJECT**: 5 occurrences
- **IMG_FALLBACK**: 4 occurrences
- **RETRO_SPRITE_PIXELATED**: 4 occurrences
- **FORM_HANDLING**: 4 occurrences
- **SMALL_TOUCH_TARGET**: 3 occurrences
- **MODAL_ON_CLOSE**: 2 occurrences
- **RAW_INPUT_TAG**: 2 occurrences
- **HEADING_HIERARCHY**: 1 occurrences

### Key Parser Findings & False Positives:
During our read-only analysis of the checker logic and violations in the code, we identified several significant false positives caused by limitations in the linter's regex-based parser:
1. **`SMALL_TOUCH_TARGET` False Positives (3 occurrences):**
   In `src/components/common/ShareButton.tsx` (lines 55, 97) and `src/pages/TrainerManager.tsx` (line 436), the linter flagged interactive components that actually had standard or dynamic sizes (e.g. `w-[44px]` which is exactly compliance size). This happened because the linter regex crossed tag boundaries and matched the `w-4`/`w-5` classes of child icon elements (`<Share2 className="w-5 h-5" />`).
2. **`MODAL_ON_CLOSE` False Positives (2 occurrences):**
   In `src/components/atoms/Modal.tsx`, the linter flagged line 17 (`export const Modal: React.FC<ModalProps> = ({`) and line 82 (`<DialogContent className="..." >`) as missing `onClose` attributes. The regex `/<(Dialog|Modal|Drawer)([^>]*?)>/` matched the TypeScript generic parameter `<ModalProps>` and the sub-component `<DialogContent>` as if they were parent Modal/Dialog tags.
3. **`RAW_INPUT_TAG` False Positives (2 occurrences):**
   In `ConditionClinic.tsx` (line 103) and `TypeForge.tsx` (line 110), the linter flagged raw `<input type="color" />` tags. These are native browser color swatch pickers; the atomic custom wrapper component `<Input>` does not natively support or style color pickers.
4. **`HARDCODED_SHADOW` False Positives (65 occurrences):**
   The linter flagged any usage of `shadow-[...]` even if it was the allowed theme variable `shadow-[var(--shadow-card)]` or `shadow-[var(--shadow-glass)]`.

---

## 2. Logic Chain
1. **Grouping & Categorization:** By grouping the violations by type, we separated them into simple structural/naming issues (which can be safely matched by regex) and complex semantic/contextual issues (which require manual developer decisions).
2. **Auto-Fix Rule Extensions:**
   - **Static Brand Colors (`STATIC_BRAND_COLOR`):** The linter requires changing `var(--color-brand)` to dynamic variables like `var(--color-primary)`. This is a clean search-and-replace that is safe to run.
   - **Raw HTML Text Tags (`RAW_TEXT_TAG`):** By changing the checker's `RAW_TEXT_TAG` auto-fix to support `p`, `h1`, `h2`, `h3`, `h4` in addition to `span`, and relaxing it to allow curly braces `{}` (while still preventing nested tags using `[^<>]*`), we can safely convert simple text/variable headers and paragraphs to MUI `<Typography>` elements.
   - **Excluding False Positives:** By adding word boundaries `\b` to the modal tag regex, excluding `type="color"` from the raw input regex, excluding `var(--shadow-card)` and `var(--shadow-glass)` from hardcoded shadow detection, and restricting touch target checks to tag boundaries (`[^>]*`), we can safely eliminate false positives.
3. **Verification of Auto-Fixes:** We copied the linter script to our directory, applied these improvements, and ran it. The total violation count dropped from 1145 to 1046, eliminating all false positives for `SMALL_TOUCH_TARGET`, `MODAL_ON_CLOSE`, and `RAW_INPUT_TAG`, and reducing `HARDCODED_SHADOW` errors from 98 to 33.

---

## 3. Caveats
- **Static Color Classes (`STATIC_COLOR_CLASS`):** We did not auto-fix type-specific styling colors (like `bg-orange-600` for Fire types) or custom PC box wallpaper styling. These are static by design and should not be dynamically switched with dark/light themes.
- **TS casting escapes (`TS_ESCAPE_ANY`):** Refactoring `any` to typed interfaces must be done manually to prevent breaking compilation and runtime behavior.

---

## 4. Conclusion
We recommend extending the auto-fix capabilities in `validate_standards.cjs` by applying the patch file we designed (`validate_standards.patch`). This safely automates resolving 177 `STATIC_BRAND_COLOR` errors, a significant portion of `RAW_TEXT_TAG` violations, and prevents false positives for `SMALL_TOUCH_TARGET`, `MODAL_ON_CLOSE`, `RAW_INPUT_TAG`, and `HARDCODED_SHADOW`.
The remaining violations are complex and must be refactored manually as listed in the appendix below.

---

## 5. Verification Method
1. Apply the patch to the linter:
   `git apply .agents/explorer_assessment/validate_standards.patch`
2. Run the linter:
   `npm run lint`
3. Verify that false positives are resolved and only genuine complex errors remain.

---

## Appendix: Proposed Auto-Fix Extensions (Regex Rules)

### A. Static Brand Color Fix
- **Regex:** `/var\(--color-brand\)/g`
- **Replacement:** `'var(--color-primary)'`

### B. Extended Raw Text Tag Fix (Headers, Paragraphs, Spans)
- **Regex:** Matches tags: `['span', 'p', 'h1', 'h2', 'h3', 'h4']`
- **Check:** Ensure inner text matches `!/[<>]/` (no nested HTML tags)
- **Replacement:**
  - `span` -> `<Typography component="span" ...>`
  - `p` -> `<Typography variant="body" ...>`
  - `h1` to `h4` -> `<Typography variant="h1" ...>` etc.

### C. False Positive Filters
- **Modal Tags Word Boundary:** Change `/<(Dialog\|Modal\|Drawer)([\s\S]*?)>/` to `/<(Dialog\|Modal\|Drawer)\b([^>]*?)>/`
- **Color Input Exclusions:** Change `/type=["']checkbox["']/i` check to `/type=["'](checkbox\|color)["']/i`
- **Shadow Exclusions:** Skip shadows containing `var(--shadow-card)` or `var(--shadow-glass)`
- **Touch Target Boundary:** Change `smallTargetRegex` to `/<(Button\|IconButton\|div\|span)([^>]*?)className\s*=\s*['"`{`]([^>]*?)['"`}]/g`

---

## Appendix: Detailed List of Complex Violations requiring Manual Refactoring

### TS_ESCAPE_ANY (256 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\atoms\Input.tsx` | 28 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const inputProps = slotProps?.input as any;` |
| `src\components\atoms\Input.tsx` | 29 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const htmlInputProps = slotProps?.htmlInput as any;` |
| `src\components\atoms\Select.tsx` | 23 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onChange={onChange as any}` |
| `src\components\molecules\MoveButton.tsx` | 15 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [moveData, setMoveData] = useState<any>(null);` |
| `src\components\organisms\battle\CatchAssistantModal.tsx` | 48 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={activeCatch.sprite_url} name={activeCatch.name} isShiny={activeCatch.is_shiny} gender={activeCatch.gender as any} sprites={activeCatch.sprites} size="lg" />` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 18 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `active_perks?: any[];` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 19 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `custom_ability?: any;` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 25 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `session: any;` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 28 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onQueueAction: (pokemonId: string, action: any) => Promise<void>;` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 104 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `(a: any) => a.id.toLowerCase() === cleanAbId \|\| a.name.toLowerCase() === cleanAbId` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 110 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative \|\| 0,` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 112 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `} as any);` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 121 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `(a: any) => a.id.toLowerCase() === cleanAbId \|\| a.name.toLowerCase() === cleanAbId` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 127 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative \|\| 0,` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 129 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `} as any);` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 136 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `(a: any) => a.id.toLowerCase() === cleanAbId \|\| a.name.toLowerCase() === cleanAbId` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 142 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative \|\| 0,` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 144 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `} as any);` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 826 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const pkmnAny = pkmn as any;` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 830 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `pkmnAny.custom_ability?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) \|\|` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 830 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `pkmnAny.custom_ability?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) \|\|` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 831 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `pkmnAny.custom_held_item?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) \|\|` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 831 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `pkmnAny.custom_held_item?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) \|\|` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 961 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{Object.values(myTrainer.inventory \|\| {}).map((item: any) => {` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 1000 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{Object.values(myTrainer.inventory \|\| {}).filter((i: any) => i.quantity > 0).length === 0 && (` |
| `src\components\organisms\BattleSetup\Step1Settings.tsx` | 24 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `setFieldSettings: React.Dispatch<React.SetStateAction<any>>;` |
| `src\components\organisms\BattleSetup\Step1Settings.tsx` | 67 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `setFieldSettings((prev: any) => ({` |
| `src\components\organisms\BattleSetup\Step1Settings.tsx` | 74 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `setFieldSettings((prev: any) => {` |
| `src\components\organisms\BattleSetup\Step1Settings.tsx` | 219 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onChange={(e) => handleFieldSettingChange(e as any)}` |
| `src\components\organisms\BattleSetup\Step1Settings.tsx` | 230 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onChange={(e) => handleFieldSettingChange(e as any)}` |
| `src\components\organisms\BattleSetup\Step1Settings.tsx` | 243 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `setFieldSettings((prev: any) => ({` |
| `src\components\organisms\BattleSetup\Step2PlayerTeam.tsx` | 111 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} isFainted={p.current_hp === 0} sprites={p.sprites} size="md" className="mb-1" />` |
| `src\components\organisms\BattleSetup\Step3OpponentTeam.tsx` | 128 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="md" />` |
| `src\components\organisms\BattleSetup\Step3OpponentTeam.tsx` | 212 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="md" className="mb-1" />` |
| `src\components\organisms\BattleSetup\Step4Review.tsx` | 62 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="sm" />` |
| `src\components\organisms\BattleSetup\Step4Review.tsx` | 88 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={p.sprite_url} name={p.name} isShiny={p.is_shiny} gender={p.gender as any} sprites={p.sprites} size="sm" />` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 11 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `selectedEntity: any;` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 67 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `(e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png';` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 88 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{Object.entries(selectedEntity.base_stats \|\| {}).map(([stat, val]: any) => (` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 131 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `(e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 157 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{selectedEntity.triggers.map((t: any, idx: number) => (` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 267 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{selectedEntity.triggers.map((t: any, idx: number) => (` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 272 | Bypassing strict TypeScript compilation checks via ':any'. Refactor code to use accurate type mappings. | `<Typography component="span" className="text-[var(--color-success)]">Actions:</Typography> {t.actions?.length \|\| 0} ({t.actions?.map((a:any) => a.id).join(', ')})` |
| `src\components\organisms\compendium\CompendiumItemsTab.tsx` | 43 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `(e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 14 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `rules: any[];` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 15 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange: (rules: any[]) => void;` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 377 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const groupedConditions: Record<number, Array<{ cond: any; originalIdx: number }>> = {};` |
| `src\components\organisms\HoverSummarySidebar.tsx` | 39 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={hoveredPokemon.gender as any}` |
| `src\components\organisms\InterceptModal.tsx` | 129 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={t.sprite_url} name={t.name} isShiny={t.is_shiny} gender={t.gender as any} sprites={t.sprites} size="sm" />` |
| `src\components\organisms\InterceptModal.tsx` | 178 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<Sprite url={target.sprite_url} name={target.name} isShiny={target.is_shiny} gender={target.gender as any} sprites={target.sprites} size="sm" />` |
| `src\components\organisms\InventoryGrid.tsx` | 128 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onChange={(e) => setSortBy(e.target.value as any)}` |
| `src\components\organisms\InventoryGrid.tsx` | 295 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={p.gender as any}` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 36 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const { data: campaign } = useFirebaseSync<any>('campaigns', campaignId);` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 46 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [meta, setMeta] = useState<any>(null);` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 143 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const data: any = await fetchPokemonData(pokemonName, level, campaignId);` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 164 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `} catch (err: any) {` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 185 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const standardAbilities = finalPokemon.available_abilities.filter((a: any) => !a.is_hidden);` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 205 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `finalPokemon.gender = genderMode as any;` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 211 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.filter((m: any) => m.level <= finalPokemon.level)` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 212 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.map((m: any) => m.name);` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 359 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={(genderMode === 'Random' ? 'Male' : genderMode) as any}` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 458 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{stagedPokemon.available_abilities.map((a: any) => (` |
| `src\components\organisms\modals\AddPokemonModal.tsx` | 504 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const val = e.target.value as any;` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 31 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `setGender: (val: any) => void;` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 38 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `setStatus: (val: any) => void;` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 45 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `hpHealers: any[];` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 46 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `statusCures: any[];` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 98 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={gender as any}` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 113 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' \|\| c.type === 'min_affection'))` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 113 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' \|\| c.type === 'min_affection'))` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 114 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.map((condSet: any[]) => {` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 115 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const validSet = condSet.filter((c: any) => c.type !== 'trigger');` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 196 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `fetchPokemonLearnset(pokemon.name).then((data: any) => {` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 234 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender: gender as any,` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 239 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `status_conditions: status !== 'None' ? [{ type: status as any, turns_active: 0 }] : [],` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 270 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender: gender as any,` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 274 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `status_conditions: status !== 'None' ? [{ type: status as any, turns_active: 0 }] : [],` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 337 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onClick={() => setActiveTab(tab as any)}` |
| `src\components\organisms\modals\EditPokemonModal\index.tsx` | 384 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `tmMoves={tmMoves as any}` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 72 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const resolveEvolutionGender = (opt: any) => {` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 109 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const evaluateConditionSet = (conds: any[]) => {` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 144 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' \|\| c.type === 'min_affection'))` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 144 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.filter((condSet: any[]) => !condSet.some((c: any) => c.type === 'location' \|\| c.type === 'min_affection'))` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 145 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.map((condSet: any[]) => ({` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 146 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `condSet: condSet.filter((c: any) => c.type !== 'trigger'),` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 150 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `if (evaluatedConditionSets.length > 0 && evaluatedConditionSets.some((s: any) => s.met)) {` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 167 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const renderConditionText = (c: any) => {` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 204 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={resolveEvolutionGender(opt) as any}` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 213 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{opt.evaluatedConditionSets.map((set: any, setIdx: number) => (` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 218 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{set.condSet.map((c: any, cIdx: number) => (` |
| `src\components\organisms\modals\TurnResolutionModal.tsx` | 23 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `previewActions: any[];` |
| `src\components\organisms\modals\TurnResolutionModal.tsx` | 24 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `chanceEvents: any[];` |
| `src\components\organisms\modals\TurnResolutionModal.tsx` | 26 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onOverrideChange: (key: string, value: any) => void;` |
| `src\components\organisms\modals\TurnResolutionModal.tsx` | 179 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{action.targetResolutions?.map((res: any, rIdx: number) => {` |
| `src\components\organisms\modals\TurnResolutionModal.tsx` | 228 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{res.chances.map((event: any) => {` |
| `src\components\organisms\PCBoxGrid.tsx` | 338 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `boxId = undefined as any; // Roster doesn't use boxId` |
| `src\components\organisms\PCBoxGrid.tsx` | 373 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `while(activeParty.length < 6) activeParty.push(null as any); // Pad array` |
| `src\components\organisms\PCBoxGrid.tsx` | 376 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `activeParty[heldPokemon.origin.index] = destPokemonId as any;` |
| `src\components\organisms\PCBoxGrid.tsx` | 873 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onChange={(e) => setSortKeySelection(e.target.value as any)}` |
| `src\components\organisms\PCBoxGrid.tsx` | 1055 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={p.gender as any}` |
| `src\components\organisms\PCBoxGrid.tsx` | 1163 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={p.gender as any}` |
| `src\components\organisms\PokemonCombatCard.tsx` | 26 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `active_perks?: any[];` |
| `src\components\organisms\PokemonCombatCard.tsx` | 27 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `custom_ability?: any;` |
| `src\components\organisms\PokemonCombatCard.tsx` | 41 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `queuedAction?: any;` |
| `src\components\organisms\PokemonCombatCard.tsx` | 42 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onQueueAction?: (id: string, action: any) => Promise<void>;` |
| `src\components\organisms\PokemonMovesTab.tsx` | 13 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `moveDetails: any[];` |
| `src\components\organisms\PokemonMovesTab.tsx` | 172 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onClick={() => setLearnerTab(t as any)}` |
| `src\components\organisms\TrainerPartyRoster.tsx` | 160 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={pokemon.gender as any}` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 36 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 86 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 107 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleLoadItem = (customItem: any, isExisting = true) => {` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 134 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const customIt: any = {` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 139 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `effect_text: data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect \|\| "",` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 150 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const customIt: any = {` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 557 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(newRules: any[]) => setItem({ ...item, triggers: newRules })}` |
| `src\components\templates\homebrew\Bestiary\BestiaryDashboard.tsx` | 36 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleDeleteClick = (pokemon: any) => {` |
| `src\components\templates\homebrew\Bestiary\BestiaryDashboard.tsx` | 52 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const getBST = (pkm: any): number => {` |
| `src\components\templates\homebrew\Bestiary\BestiaryDashboard.tsx` | 54 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `return Object.values(pkm.base_stats).reduce((a: any, b: any) => Number(a) + Number(b), 0) as number;` |
| `src\components\templates\homebrew\Bestiary\BestiaryDashboard.tsx` | 54 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `return Object.values(pkm.base_stats).reduce((a: any, b: any) => Number(a) + Number(b), 0) as number;` |
| `src\components\templates\homebrew\Bestiary\BestiaryDashboard.tsx` | 57 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const getCatchDC = (pkm: any) => {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 27 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `evolution_details: any[];` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 52 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `function parseEvolutionDetails(details: any): any[] {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 52 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `function parseEvolutionDetails(details: any): any[] {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 55 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const conds: any[] = [];` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 105 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `export default function PokemonEditor({ campaignId, initialPokemon, onClose }: { campaignId: string; initialPokemon?: any; onClose?: () => void }) {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 165 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `evolutions: [] as { target_species: string; conditions: any[] }[],` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 166 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `forms: [] as any[]` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 200 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const bst = Object.values(pokemon.base_stats).reduce((a: any, b: any) => Number(a) + Number(b), 0) as number;` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 200 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const bst = Object.values(pokemon.base_stats).reduce((a: any, b: any) => Number(a) + Number(b), 0) as number;` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 222 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const fetchedTypes = data.types.map((t: any) => t.type.name.charAt(0).toUpperCase() + t.type.name.slice(1));` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 228 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `hp: data.stats.find((s: any) => s.stat.name === 'hp')?.base_stat \|\| 50,` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 229 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `attack: data.stats.find((s: any) => s.stat.name === 'attack')?.base_stat \|\| 50,` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 230 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `defense: data.stats.find((s: any) => s.stat.name === 'defense')?.base_stat \|\| 50,` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 231 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `'special-attack': data.stats.find((s: any) => s.stat.name === 'special-attack')?.base_stat \|\| 50,` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 232 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `'special-defense': data.stats.find((s: any) => s.stat.name === 'special-defense')?.base_stat \|\| 50,` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 233 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `speed: data.stats.find((s: any) => s.stat.name === 'speed')?.base_stat \|\| 50,` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 236 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const fetchedAbilities = data.abilities.map((a: any) =>` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 242 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `if (data.moves.some((m: any) => m.version_group_details.some((vg: any) => v === vg.version_group.name))) {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 242 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `if (data.moves.some((m: any) => m.version_group_details.some((vg: any) => v === vg.version_group.name))) {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 252 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `data.moves.forEach((m: any) => {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 253 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const detail = m.version_group_details.find((vg: any) => vg.version_group.name === bestVersion);` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 271 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `let evolutions: { target_species: string; conditions: any[] }[] = [];` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 294 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `evolutions = currentNode.evolves_to.map((child: any) => {` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 338 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const lowerTypes = data.types.map((t: any) => t.type.name.toLowerCase());` |
| `src\components\templates\homebrew\Bestiary\PokemonEditor.tsx` | 339 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const abilitiesList = data.abilities.map((a: any) => a.ability.name.toLowerCase());` |
| `src\components\templates\homebrew\Bestiary\steps\Step1Identity.tsx` | 17 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `export default function Step1Identity({ pokemon, setPokemon, onClone, isCloning, cloneError }: any) {` |
| `src\components\templates\homebrew\Bestiary\steps\Step2Biology.tsx` | 10 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `export default function Step2Biology({ pokemon, setPokemon }: any) {` |
| `src\components\templates\homebrew\Bestiary\steps\Step3Stats.tsx` | 8 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `export default function Step3Stats({ pokemon, setPokemon }: any) {` |
| `src\components\templates\homebrew\Bestiary\steps\Step3Stats.tsx` | 54 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `Total: <Typography variant="caption" className="text-[var(--text-core)] ml-1 text-sm font-bold opacity-100 inline-block">{Object.values(pokemon.base_stats).reduce((a: any, b: any) => a + b, 0) as number}</Typography>` |
| `src\components\templates\homebrew\Bestiary\steps\Step3Stats.tsx` | 54 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `Total: <Typography variant="caption" className="text-[var(--text-core)] ml-1 text-sm font-bold opacity-100 inline-block">{Object.values(pokemon.base_stats).reduce((a: any, b: any) => a + b, 0) as number}</Typography>` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 10 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `export default function Step4Learnset({ pokemon, setPokemon, campaignId }: any) {` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 35 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const officialMoves = movesData.results.map((m: any) => formatName(m.name));` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 36 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const officialAbilities = abilitiesData.results.map((a: any) => formatName(a.name));` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 46 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `homebrewMoves = customMoves.map((m: any) => `${formatName(m.name)} [Homebrew]`);` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 47 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `homebrewAbilities = customAbilities.map((a: any) => `${formatName(a.name)} [Homebrew]`);` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 112 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `[category]: pokemon.learnset[category].filter((_: any, idx: number) => idx !== indexToRemove)` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 215 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{pokemon.learnset.levelUp.map((m: any, idx: number) => (` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 12 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `export default function Step5Evolution({ pokemon, setPokemon, campaignId }: any) {` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 50 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const updateEvolutionPath = (index: number, field: string, value: any) => {` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 59 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `evolutions: pokemon.evolutions.filter((_: any, i: number) => i !== index)` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 70 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const updateCondition = (evoIndex: number, condIndex: number, field: string, value: any) => {` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 78 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `newEvos[evoIndex].conditions = newEvos[evoIndex].conditions.filter((_: any, i: number) => i !== condIndex);` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 158 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{pokemon.evolutions.map((evo: any, idx: number) => (` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 187 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{evo.conditions.map((cond: any, condIdx: number) => (` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 202 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(val: any) => updateCondition(idx, condIdx, 'value', val \|\| 0)}` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 210 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 221 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 235 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}` |
| `src\components\templates\homebrew\Bestiary\steps\Step5Evolution.tsx` | 280 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}` |
| `src\components\templates\homebrew\Rulebook\ConditionClinic.tsx` | 26 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\Rulebook\ConditionClinic.tsx` | 222 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(newRules: any[]) => setCondition({...condition, triggers: newRules})}` |
| `src\components\templates\homebrew\Rulebook\TrainerSkillTree.tsx` | 23 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\Rulebook\TrainerSkillTree.tsx` | 160 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(newRules: any[]) => setSkill({...skill, triggers: newRules})}` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 27 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [ability, setAbility] = useState<any>({` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 31 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[],` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 80 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const extractPropertiesFromTriggers = (triggers: any[]) => {` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 81 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const props: any = {` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 167 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const hasTurnCondition = trigger.conditions?.some((c: any) => c.id === 'check_turns_on_field');` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 498 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const weatherCond = trigger.conditions?.find((c: any) => c.id === 'check_weather');` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 542 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const desc = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect \|\|` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 543 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text \|\| '';` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 547 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const customAb: any = {` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 557 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const customAb: any = {` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 569 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleLoadAbility = (customAb: any, isExisting = true) => {` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 654 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[],` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 727 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const cleanedAbility: any = {` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 1201 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(newRules: any[]) => setAbility({ ...ability, triggers: newRules })}` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 1304 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(e: any) => {` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 48 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 87 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleMechanicChange = (field: string, value: any) => {` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 115 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 136 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleLoadMove = (customMove: any, isExisting = true) => {` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 171 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const desc = data.effect_entries?.find((e: any) => e.language.name === 'en')?.short_effect \|\|` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 172 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `data.flavor_text_entries?.find((e: any) => e.language.name === 'en')?.flavor_text \|\| '';` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 176 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const customM: any = {` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 199 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const customM: any = {` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 705 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(newRules: any[]) => setMove({ ...move, triggers: newRules })}` |
| `src\components\templates\homebrew\WorldMap\EnvironmentForge.tsx` | 24 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `triggers: [] as any[]` |
| `src\components\templates\homebrew\WorldMap\EnvironmentForge.tsx` | 182 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `onChange={(newRules: any[]) => setEnvironment({...environment, triggers: newRules})}` |
| `src\pages\BattleSetup.tsx` | 110 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const pkmn = pokemonInstances.find(p => p.id === id) as any;` |
| `src\pages\BattleSetup.tsx` | 112 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const updates: any = {};` |
| `src\pages\Compendium.tsx` | 100 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `setAbilitiesList(abData.results.map((a: any) => a.name));` |
| `src\pages\Compendium.tsx` | 147 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `let data: any = null;` |
| `src\pages\Compendium.tsx` | 343 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `Object.entries(blacklist).forEach(([slug, rules]: any) => {` |
| `src\pages\Compendium.tsx` | 419 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `setActiveTab(t.id as any);` |
| `src\pages\Compendium.tsx` | 491 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onClick={() => setSourceFilter(src as any)}` |
| `src\pages\DMBattlePage.tsx` | 40 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [session, setSession] = useState<any>(null);` |
| `src\pages\DMBattlePage.tsx` | 42 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [sessionError, setSessionError] = useState<any>(null);` |
| `src\pages\DMBattlePage.tsx` | 382 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `(a: any) => a.id.toLowerCase() === cleanAbId \|\| a.name.toLowerCase() === cleanAbId` |
| `src\pages\DMBattlePage.tsx` | 388 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative \|\| 0,` |
| `src\pages\DMBattlePage.tsx` | 416 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `(a: any) => a.id.toLowerCase() === cleanAbId \|\| a.name.toLowerCase() === cleanAbId` |
| `src\pages\DMBattlePage.tsx` | 422 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative \|\| 0,` |
| `src\pages\DMBattlePage.tsx` | 448 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `(a: any) => a.id.toLowerCase() === cleanAbId \|\| a.name.toLowerCase() === cleanAbId` |
| `src\pages\DMBattlePage.tsx` | 454 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `initiative: turnOrder.find((t: any) => t.id === p.id)?.initiative \|\| 0,` |
| `src\pages\DMBattlePage.tsx` | 471 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.map((t: any) => combatants.find(c => c.id === t.id))` |
| `src\pages\DMBattlePage.tsx` | 526 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const getFormChangeTarget = (combatant: any): string \| null => {` |
| `src\pages\DMBattlePage.tsx` | 531 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const changeFormAct = trigger.actions?.find((a: any) => a.id === 'change_form');` |
| `src\pages\DMBattlePage.tsx` | 544 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const combatant = cbt as any;` |
| `src\pages\DMBattlePage.tsx` | 563 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `await updatePokemon(combatant.id, { form_stats: formStatsObj } as any);` |
| `src\pages\DMBattlePage.tsx` | 695 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleGlobalStateChange = async (field: string, value: any) => {` |
| `src\pages\DMBattlePage.tsx` | 808 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const nextTurnOrder = turnOrder.filter((t: any) => t.id !== pokemon.id);` |
| `src\pages\DMBattlePage.tsx` | 819 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleQueueAction = async (pokemonId: string, action: any) => {` |
| `src\pages\DMBattlePage.tsx` | 879 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const nextTurnOrder = activeStates.map((c: any) => {` |
| `src\pages\DMBattlePage.tsx` | 882 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `}).sort((a: any, b: any) => b.initiative - a.initiative);` |
| `src\pages\DMBattlePage.tsx` | 882 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `}).sort((a: any, b: any) => b.initiative - a.initiative);` |
| `src\pages\DMBattlePage.tsx` | 935 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `} as any);` |
| `src\pages\DMBattlePage.tsx` | 1277 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `{activeTimelineList.map((c: any, i: number) => {` |
| `src\pages\DMBattlePage.tsx` | 1291 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `title={`${c.name} - Initiative Speed Score: ${session?.turn_order?.find((t: any) => t.id === c.id)?.initiative \|\| 0}`}` |
| `src\pages\HomebrewEngine.tsx` | 47 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onClick={() => setActiveTab(tab as any)}` |
| `src\pages\Login.tsx` | 79 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `} catch (err: any) {` |
| `src\pages\Settings.tsx` | 55 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `} catch (err: any) {` |
| `src\pages\Settings.tsx` | 76 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `} catch (err: any) {` |
| `src\pages\Settings.tsx` | 102 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `} catch (err: any) {` |
| `src\pages\TrainerBattlePage.tsx` | 30 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [session, setSession] = useState<any>(null);` |
| `src\pages\TrainerBattlePage.tsx` | 32 | Bypassing strict TypeScript compilation checks via '<any>'. Refactor code to use accurate type mappings. | `const [sessionError, setSessionError] = useState<any>(null);` |
| `src\pages\TrainerBattlePage.tsx` | 82 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleQueueAction = async (pokemonId: string, action: any) => {` |
| `src\pages\TrainerBattlePage.tsx` | 169 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.map((c: any) => {` |
| `src\pages\TrainerBattlePage.tsx` | 173 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.sort((a: any, b: any) => b.initiative - a.initiative);` |
| `src\pages\TrainerBattlePage.tsx` | 173 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `.sort((a: any, b: any) => b.initiative - a.initiative);` |
| `src\pages\TrainerBattlePage.tsx` | 187 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleUpdateInventory = async (newInventory: any) => {` |
| `src\pages\TrainerBattlePage.tsx` | 191 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleInventoryUseItem = async (pokemonId: string, itemKey: string, item: any) => {` |
| `src\pages\TrainerBattlePage.tsx` | 464 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `onClick={() => setActiveTab(tab.id as any)}` |
| `src\pages\TrainerManager.tsx` | 59 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender={heldPokemonData.gender as any}` |
| `src\pages\TrainerManager.tsx` | 83 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const nextMoves = { ...((p as any).moves_details \|\| {}) };` |
| `src\pages\TrainerManager.tsx` | 108 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const nextMoves = { ...((p as any).moves_details \|\| {}) };` |
| `src\pages\TrainerManager.tsx` | 133 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `const nextMoves = { ...((p as any).moves_details \|\| {}) };` |
| `src\pages\TrainerManager.tsx` | 283 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const handleInventoryUseItem = async (pokemonId: string, itemKey: string, item: any) => {` |
| `src\pages\TrainerManager.tsx` | 315 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `let fallbackItemData: any = null;` |
| `src\pages\TrainerManager.tsx` | 349 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `gender: pData.gender as any` |
| `src\pages\TrainerManager.tsx` | 366 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `while (newParty.length < 6) newParty.push(null as any);` |
| `src\pages\TrainerManager.tsx` | 371 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `newParty[heldPokemon.origin.index] = destPokemonId as any;` |
| `src\pages\TrainerManager.tsx` | 373 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const originBox = newBoxes.find((b: any) => b.boxID === heldPokemon.origin.boxId);` |
| `src\pages\TrainerManager.tsx` | 380 | Bypassing strict TypeScript compilation checks via ': any'. Refactor code to use accurate type mappings. | `const destBox = newBoxes.find((b: any) => b.boxID === destination.boxId);` |
| `src\pages\TrainerManager.tsx` | 500 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `editForm={editForm as any}` |
| `src\pages\TrainerManager.tsx` | 501 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `setEditForm={setEditForm as any}` |
| `src\pages\TrainerManager.tsx` | 554 | Bypassing strict TypeScript compilation checks via 'as any'. Refactor code to use accurate type mappings. | `<HoverSummarySidebar hoveredPokemon={hoveredPokemon as any} />` |

### LAYOUT_HARDCODED_PIXELS (73 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\atoms\Button.tsx` | 28 | Arbitrary hardcoded layout size 'h-[54px]' found. Use responsive spacing or standard layout patterns. | `lg: "px-8 py-3.5 text-lg h-[54px]"` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 464 | Arbitrary hardcoded layout size 'w-[180px]' found. Use responsive spacing or standard layout patterns. | `className={`w-[180px] shrink-0 transition-[border-color,box-shadow,background-color] duration-200 select-none snap-center relative overflow-hidden rounded-2xl border-2 bg-[var(--bg-panel)]/90 backdrop-blur-xl ${targetStyle}`} elevation={1}>` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 489 | Arbitrary hardcoded layout size 'h-[150px]' found. Use responsive spacing or standard layout patterns. | `<div className="h-[150px] bg-[var(--bg-surface)]/60 rounded-lg flex items-center justify-center border border-[var(--border-subtle)]/50 relative overflow-hidden">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 565 | Arbitrary hardcoded layout size 'max-w-[120px]' found. Use responsive spacing or standard layout patterns. | `<span className="capitalize truncate max-w-[120px]">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 587 | Arbitrary hardcoded layout size 'min-h-[420px]' found. Use responsive spacing or standard layout patterns. | `<div className="h-full min-h-[420px] flex flex-col justify-start overflow-hidden relative pb-1 gap-3 select-none">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 613 | Arbitrary hardcoded layout size 'min-h-[230px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex-grow flex flex-col justify-center min-h-[230px] max-h-[285px] relative overflow-hidden">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 613 | Arbitrary hardcoded layout size 'max-h-[285px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex-grow flex flex-col justify-center min-h-[230px] max-h-[285px] relative overflow-hidden">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 623 | Arbitrary hardcoded layout size 'w-[180px]' found. Use responsive spacing or standard layout patterns. | `<div className="w-[180px] shrink-0 snap-center text-center py-6 border border-dashed border-[var(--border-subtle)] rounded-2xl opacity-40 italic text-xs flex items-center justify-center bg-[var(--bg-panel)]/40 h-[140px]">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 623 | Arbitrary hardcoded layout size 'h-[140px]' found. Use responsive spacing or standard layout patterns. | `<div className="w-[180px] shrink-0 snap-center text-center py-6 border border-dashed border-[var(--border-subtle)] rounded-2xl opacity-40 italic text-xs flex items-center justify-center bg-[var(--bg-panel)]/40 h-[140px]">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 634 | Arbitrary hardcoded layout size 'min-h-[230px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex-grow flex flex-col justify-center min-h-[230px] max-h-[285px] relative overflow-hidden">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 634 | Arbitrary hardcoded layout size 'max-h-[285px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex-grow flex flex-col justify-center min-h-[230px] max-h-[285px] relative overflow-hidden">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 665 | Arbitrary hardcoded layout size 'min-w-[100px]' found. Use responsive spacing or standard layout patterns. | `className="p-2.5 bg-[var(--bg-panel)] hover:bg-[var(--bg-surface)] rounded-xl flex flex-col items-center gap-1.5 border border-[var(--border-subtle)] min-w-[100px] cursor-pointer"` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 791 | Arbitrary hardcoded layout size 'min-w-[60px]' found. Use responsive spacing or standard layout patterns. | `className={`flex-1 min-w-[60px] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'FIGHT' ? 'bg-[var(--color-danger)]/40 text-[var(--color-danger)] border-[var(--color-danger)]/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 797 | Arbitrary hardcoded layout size 'min-w-[65px]' found. Use responsive spacing or standard layout patterns. | `className={`flex-1 min-w-[65px] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'POKEMON' ? 'bg-[var(--color-primary)]/40 text-[var(--color-primary)] border-[var(--color-primary)]/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 803 | Arbitrary hardcoded layout size 'min-w-[55px]' found. Use responsive spacing or standard layout patterns. | `className={`flex-1 min-w-[55px] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'BAG' ? 'bg-[var(--color-success)]/40 text-[var(--color-success)] border-[var(--color-success)]/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 809 | Arbitrary hardcoded layout size 'min-w-[55px]' found. Use responsive spacing or standard layout patterns. | `className={`flex-1 min-w-[55px] min-h-[38px] py-1.5 px-2 text-[10px] font-bold uppercase rounded-lg transition-colors cursor-pointer border ${activeTab === 'RUN' ? 'bg-amber-950/40 text-amber-400 border-amber-500/30' : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-core)]'}`}` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 821 | Arbitrary hardcoded layout size 'max-h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="grid grid-cols-1 gap-2 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 888 | Arbitrary hardcoded layout size 'max-h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-2 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 960 | Arbitrary hardcoded layout size 'max-h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-2 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">` |
| `src\components\organisms\CampaignNavigation.tsx` | 316 | Arbitrary hardcoded layout size 'max-w-[120px]' found. Use responsive spacing or standard layout patterns. | `<span className="max-w-[120px] truncate">` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 164 | Arbitrary hardcoded layout size 'min-w-[60px]' found. Use responsive spacing or standard layout patterns. | `className: "p-1.5 text-xs font-mono min-w-[60px] w-auto max-w-[100px] bg-[var(--bg-surface)] text-[var(--text-core)] border-none"` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 164 | Arbitrary hardcoded layout size 'max-w-[100px]' found. Use responsive spacing or standard layout patterns. | `className: "p-1.5 text-xs font-mono min-w-[60px] w-auto max-w-[100px] bg-[var(--bg-surface)] text-[var(--text-core)] border-none"` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 168 | Arbitrary hardcoded layout size 'min-w-[60px]' found. Use responsive spacing or standard layout patterns. | `className="min-w-[60px] max-w-[100px] border border-[var(--border-subtle)]"` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 168 | Arbitrary hardcoded layout size 'max-w-[100px]' found. Use responsive spacing or standard layout patterns. | `className="min-w-[60px] max-w-[100px] border border-[var(--border-subtle)]"` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 191 | Arbitrary hardcoded layout size 'min-w-[100px]' found. Use responsive spacing or standard layout patterns. | `className: "p-1.5 text-xs bg-[var(--bg-surface)] text-[var(--text-core)] w-full sm:min-w-[100px] border-none"` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 195 | Arbitrary hardcoded layout size 'min-w-[100px]' found. Use responsive spacing or standard layout patterns. | `className="w-full sm:min-w-[100px] flex-1 border border-[var(--border-subtle)]"` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 201 | Arbitrary hardcoded layout size 'min-w-[150px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex-1 w-full sm:min-w-[150px]">` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 216 | Arbitrary hardcoded layout size 'min-w-[150px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex-1 w-full sm:min-w-[150px]">` |
| `src\components\organisms\DynamicRuleBuilder.tsx` | 317 | Arbitrary hardcoded layout size 'min-w-[80px]' found. Use responsive spacing or standard layout patterns. | `<div key={param.id} className="flex flex-col gap-1 min-w-[80px]">` |
| `src\components\organisms\HoverSummarySidebar.tsx` | 88 | Arbitrary hardcoded layout size 'max-w-[120px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex justify-between"><Typography component="span" className="text-[var(--text-subtle)]">Ability</Typography><span className="text-[var(--text-core)] font-bold capitalize truncate max-w-[120px]" title={hoveredPokemon.ability_id.replace('-',' ')}>{hoveredPokemon.ability_id.replace('-',' ')}</span></div>` |
| `src\components\organisms\HoverSummarySidebar.tsx` | 89 | Arbitrary hardcoded layout size 'max-w-[120px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex justify-between"><Typography component="span" className="text-[var(--text-subtle)]">Item</Typography><span className="text-[var(--text-core)] font-bold capitalize truncate max-w-[120px]" title={hoveredPokemon.held_item_id ? hoveredPokemon.held_item_id.replace('-',' ') : 'None'}>{hoveredPokemon.held_item_id ? hoveredPokemon.held_item_id.replace('-',' ') : 'None'}</span></div>` |
| `src\components\organisms\modals\TurnResolutionModal.tsx` | 178 | Arbitrary hardcoded layout size 'w-[480px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-2 shrink-0 w-full md:w-[480px]">` |
| `src\components\organisms\PCBoxGrid.tsx` | 837 | Arbitrary hardcoded layout size 'max-w-[280px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex items-center gap-1.5 overflow-x-auto max-w-[280px] lg:max-w-[400px] xl:max-w-[500px] no-scrollbar py-0.5">` |
| `src\components\organisms\PCBoxGrid.tsx` | 837 | Arbitrary hardcoded layout size 'max-w-[400px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex items-center gap-1.5 overflow-x-auto max-w-[280px] lg:max-w-[400px] xl:max-w-[500px] no-scrollbar py-0.5">` |
| `src\components\organisms\PCBoxGrid.tsx` | 837 | Arbitrary hardcoded layout size 'max-w-[500px]' found. Use responsive spacing or standard layout patterns. | `<div className="flex items-center gap-1.5 overflow-x-auto max-w-[280px] lg:max-w-[400px] xl:max-w-[500px] no-scrollbar py-0.5">` |
| `src\components\organisms\TrainerPartyRoster.tsx` | 223 | Arbitrary hardcoded layout size 'min-h-[100px]' found. Use responsive spacing or standard layout patterns. | `className={`border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/20 hover:bg-[var(--bg-raised)]/60 text-[var(--text-subtle)]/70 hover:text-[var(--text-subtle)] flex flex-col items-center justify-center min-h-[100px] md:min-h-[160px] cursor-pointer transition-all duration-200` |
| `src\components\organisms\TrainerPartyRoster.tsx` | 223 | Arbitrary hardcoded layout size 'min-h-[160px]' found. Use responsive spacing or standard layout patterns. | `className={`border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/20 hover:bg-[var(--bg-raised)]/60 text-[var(--text-subtle)]/70 hover:text-[var(--text-subtle)] flex flex-col items-center justify-center min-h-[100px] md:min-h-[160px] cursor-pointer transition-all duration-200` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 281 | Arbitrary hardcoded layout size 'max-h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-1">` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 352 | Arbitrary hardcoded layout size 'max-h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-1">` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 988 | Arbitrary hardcoded layout size 'max-h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-1">` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 1050 | Arbitrary hardcoded layout size 'max-h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-1">` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 1219 | Arbitrary hardcoded layout size 'max-h-[400px]' found. Use responsive spacing or standard layout patterns. | `<div className="p-4 border-t border-[var(--border-subtle)] space-y-4 text-xs text-[var(--text-subtle)] max-h-[400px] overflow-y-auto">` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 334 | Arbitrary hardcoded layout size 'max-h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-1">` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 405 | Arbitrary hardcoded layout size 'max-h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-1">` |
| `src\pages\Compendium.tsx` | 509 | Arbitrary hardcoded layout size 'max-h-[400px]' found. Use responsive spacing or standard layout patterns. | `<div className="grid grid-cols-2 gap-2 max-h-[400px] overflow-y-auto pr-1">` |
| `src\pages\DMBattlePage.tsx` | 977 | Arbitrary hardcoded layout size 'min-w-[120px]' found. Use responsive spacing or standard layout patterns. | `className="min-w-[120px] font-bold text-sm h-10"` |
| `src\pages\DMBattlePage.tsx` | 988 | Arbitrary hardcoded layout size 'min-w-[120px]' found. Use responsive spacing or standard layout patterns. | `className="min-w-[120px] font-bold text-sm h-10"` |
| `src\pages\DMBattlePage.tsx` | 999 | Arbitrary hardcoded layout size 'min-w-[120px]' found. Use responsive spacing or standard layout patterns. | `className="min-w-[120px] font-bold text-sm h-10"` |
| `src\pages\DMBattlePage.tsx` | 1221 | Arbitrary hardcoded layout size 'min-w-[140px]' found. Use responsive spacing or standard layout patterns. | `className="p-4 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface)] rounded-xl flex flex-col items-center gap-2 border border-[var(--border-subtle)] min-w-[140px] cursor-pointer"` |
| `src\pages\DMBattlePage.tsx` | 1298 | Arbitrary hardcoded layout size 'max-w-[80px]' found. Use responsive spacing or standard layout patterns. | `<span className="capitalize text-xs font-black truncate max-w-[80px]">` |
| `src\pages\Home.tsx` | 102 | Arbitrary hardcoded layout size 'w-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[10%] left-[5%] w-[350px] h-[350px] rounded-full bg-[var(--color-brand)]/5 blur-[90px] pointer-events-none animate-pulse duration-[8s]" />` |
| `src\pages\Home.tsx` | 102 | Arbitrary hardcoded layout size 'h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[10%] left-[5%] w-[350px] h-[350px] rounded-full bg-[var(--color-brand)]/5 blur-[90px] pointer-events-none animate-pulse duration-[8s]" />` |
| `src\pages\Home.tsx` | 103 | Arbitrary hardcoded layout size 'w-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[10%] right-[5%] w-[350px] h-[350px] rounded-full bg-[var(--color-secondary)]/5 blur-[90px] pointer-events-none animate-pulse duration-[12s]" />` |
| `src\pages\Home.tsx` | 103 | Arbitrary hardcoded layout size 'h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[10%] right-[5%] w-[350px] h-[350px] rounded-full bg-[var(--color-secondary)]/5 blur-[90px] pointer-events-none animate-pulse duration-[12s]" />` |
| `src\pages\Home.tsx` | 286 | Arbitrary hardcoded layout size 'min-h-[230px]' found. Use responsive spacing or standard layout patterns. | `<Card variant="ghost" className="flex flex-col items-center justify-center text-center min-h-[230px] border border-[var(--border-subtle)]/80 relative p-6" elevation={1}>` |
| `src\pages\Home.tsx` | 354 | Arbitrary hardcoded layout size 'min-h-[230px]' found. Use responsive spacing or standard layout patterns. | `<Card variant="ghost" className="flex flex-col items-center justify-center text-center min-h-[230px] border border-[var(--border-subtle)]/80 relative p-6" elevation={1}>` |
| `src\pages\HomebrewEngine.tsx` | 30 | Arbitrary hardcoded layout size 'min-h-[500px]' found. Use responsive spacing or standard layout patterns. | `<Card variant="panel" padding="lg" className="min-h-[500px] flex flex-col items-center justify-center mt-6" elevation={1}>` |
| `src\pages\Login.tsx` | 140 | Arbitrary hardcoded layout size 'w-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[-10%] right-[-10%] w-[350px] h-[350px] rounded-full bg-[var(--color-brand)]/10 blur-[100px] pointer-events-none" />` |
| `src\pages\Login.tsx` | 140 | Arbitrary hardcoded layout size 'h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[-10%] right-[-10%] w-[350px] h-[350px] rounded-full bg-[var(--color-brand)]/10 blur-[100px] pointer-events-none" />` |
| `src\pages\Login.tsx` | 141 | Arbitrary hardcoded layout size 'w-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[-10%] left-[-10%] w-[350px] h-[350px] rounded-full bg-[var(--color-secondary)]/10 blur-[100px] pointer-events-none" />` |
| `src\pages\Login.tsx` | 141 | Arbitrary hardcoded layout size 'h-[350px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[-10%] left-[-10%] w-[350px] h-[350px] rounded-full bg-[var(--color-secondary)]/10 blur-[100px] pointer-events-none" />` |
| `src\pages\Settings.tsx` | 112 | Arbitrary hardcoded layout size 'w-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[-5%] left-[-5%] w-[300px] h-[300px] rounded-full bg-[var(--color-brand)]/5 blur-[80px] pointer-events-none" />` |
| `src\pages\Settings.tsx` | 112 | Arbitrary hardcoded layout size 'h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[-5%] left-[-5%] w-[300px] h-[300px] rounded-full bg-[var(--color-brand)]/5 blur-[80px] pointer-events-none" />` |
| `src\pages\Settings.tsx` | 113 | Arbitrary hardcoded layout size 'w-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[-5%] right-[-5%] w-[300px] h-[300px] rounded-full bg-[var(--color-secondary)]/5 blur-[80px] pointer-events-none" />` |
| `src\pages\Settings.tsx` | 113 | Arbitrary hardcoded layout size 'h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[-5%] right-[-5%] w-[300px] h-[300px] rounded-full bg-[var(--color-secondary)]/5 blur-[80px] pointer-events-none" />` |
| `src\pages\ShareDetail.tsx` | 18 | Arbitrary hardcoded layout size 'w-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[-10%] left-[-10%] w-[300px] h-[300px] rounded-full bg-[var(--color-brand)]/10 blur-[90px] pointer-events-none" />` |
| `src\pages\ShareDetail.tsx` | 18 | Arbitrary hardcoded layout size 'h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute top-[-10%] left-[-10%] w-[300px] h-[300px] rounded-full bg-[var(--color-brand)]/10 blur-[90px] pointer-events-none" />` |
| `src\pages\ShareDetail.tsx` | 19 | Arbitrary hardcoded layout size 'w-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[-10%] right-[-10%] w-[300px] h-[300px] rounded-full bg-[var(--color-secondary)]/10 blur-[90px] pointer-events-none" />` |
| `src\pages\ShareDetail.tsx` | 19 | Arbitrary hardcoded layout size 'h-[300px]' found. Use responsive spacing or standard layout patterns. | `<div className="absolute bottom-[-10%] right-[-10%] w-[300px] h-[300px] rounded-full bg-[var(--color-secondary)]/10 blur-[90px] pointer-events-none" />` |
| `src\pages\TrainerManager.tsx` | 409 | Arbitrary hardcoded layout size 'max-w-[1600px]' found. Use responsive spacing or standard layout patterns. | `className="p-6 max-w-[1600px] mx-auto min-h-[100dvh]"` |
| `src\pages\TrainerManager.tsx` | 521 | Arbitrary hardcoded layout size 'min-h-[500px]' found. Use responsive spacing or standard layout patterns. | `<div className="h-full min-h-[500px]">` |
| `src\pages\TrainerManager.tsx` | 533 | Arbitrary hardcoded layout size 'min-h-[500px]' found. Use responsive spacing or standard layout patterns. | `<div className="h-full min-h-[500px]">` |
| `src\pages\TrainerManager.tsx` | 546 | Arbitrary hardcoded layout size 'min-h-[500px]' found. Use responsive spacing or standard layout patterns. | `<Card variant="ghost" className="flex flex-col items-center justify-center h-full opacity-50 p-10 min-h-[500px]" elevation={1}>` |

### RAW_DIV_TEXT (13 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\battle\BattleActionLog.tsx` | 82 | Raw text node 'No actions logged yet...' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-center opacity-40 italic mt-10">` |
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 623 | Raw text node 'No active opponents' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="w-[180px] shrink-0 snap-center text-center py-6 border border-dashed border-[var(--border-subtle)] rounded-2xl opacity-40 italic text-xs flex items-center justify-center bg-[var(--bg-panel)]/40 h-[140px]">` |
| `src\components\organisms\BattleSetup\Step2PlayerTeam.tsx` | 64 | Raw text node 'Player Team Roster' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-xs text-[var(--color-primary)] font-bold uppercase tracking-wider">Player Team Roster</div>` |
| `src\components\organisms\BattleSetup\Step3OpponentTeam.tsx` | 96 | Raw text node 'Wild Encounter Roster' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-xs text-[var(--color-danger)] font-bold uppercase tracking-wider">Wild Encounter Roster</div>` |
| `src\components\organisms\BattleSetup\Step3OpponentTeam.tsx` | 165 | Raw text node 'Opponent Team Roster' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-xs text-[var(--color-danger)] font-bold uppercase tracking-wider">Opponent Team Roster</div>` |
| `src\components\organisms\BattleSetup\Step4Review.tsx` | 40 | Raw text node 'Asymmetric Encounter Detected' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-sm font-bold">Asymmetric Encounter Detected</div>` |
| `src\components\organisms\CampaignNavigation.tsx` | 247 | Raw text node 'Background Mode' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-[10px] font-bold text-[var(--text-subtle)] mb-2 uppercase tracking-wider">` |
| `src\components\organisms\CampaignNavigation.tsx` | 282 | Raw text node 'Accent Color' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="px-4 text-[10px] font-bold text-[var(--text-subtle)] mb-1 uppercase tracking-wider">` |
| `src\components\organisms\InventoryGrid.tsx` | 204 | Raw text node 'No items found.' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="p-4 text-center opacity-50 text-sm">` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 116 | Raw text node 'FAINTED' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-[var(--color-hp-low)] text-white font-black px-4 py-1 rounded-lg transform -rotate-6 shadow-2xl z-30 tracking-widest text-sm">` |
| `src\components\templates\homebrew\Bestiary\steps\Step2Biology.tsx` | 253 | Raw text node 'VTT Math Simulator' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="absolute top-0 right-0 bg-[var(--color-brand)] text-[var(--bg-surface)] text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-bl-lg">` |
| `src\pages\ShareDetail.tsx` | 79 | Raw text node 'Combat modifiers' found directly inside <div>. Wrap text in a <Typography> component instead. | `<div className="text-xs font-bold text-[var(--text-core)] opacity-50 uppercase tracking-wider mb-3">` |
| `src\pages\TrainerBattlePage.tsx` | 255 | Raw text node 'Loading...' found directly inside <div>. Wrap text in a <Typography> component instead. | `return <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] flex items-center justify-center">Loading...</div>;` |

### NESTED_TYPOGRAPHY (13 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\BattleSetup\Step3OpponentTeam.tsx` | 130 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="h4" className="capitalize flex items-center gap-2">` |
| `src\components\organisms\BattleSetup\Step4Review.tsx` | 90 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="h4" className="capitalize flex items-center gap-2">` |
| `src\components\organisms\InterceptModal.tsx` | 69 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="h3" as="h2">` |
| `src\components\organisms\PokemonCombatCard.tsx` | 581 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography` |
| `src\components\organisms\PokemonInfoTab.tsx` | 55 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="label" className="mb-1 flex justify-between block">` |
| `src\components\organisms\TrainerPartyRoster.tsx` | 118 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography` |
| `src\components\organisms\TrainerProfileHeader.tsx` | 99 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="body" color="subtle" className="flex items-center gap-1 bg-[var(--bg-surface)] px-3 py-1 rounded-full text-sm border border-[var(--border-subtle)] font-mono">` |
| `src\components\templates\homebrew\Bestiary\steps\Step3Stats.tsx` | 53 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="label">` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 243 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="label" className="mb-3 flex justify-between items-center block">` |
| `src\components\templates\homebrew\Bestiary\steps\Step4Learnset.tsx` | 274 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="label" className="mb-3 flex justify-between items-center block">` |
| `src\pages\Home.tsx` | 113 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="h1" className="text-4xl md:text-6xl font-display font-black tracking-tight leading-none">` |
| `src\pages\Home.tsx` | 328 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="caption" className="font-mono bg-[var(--bg-surface)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]/50 truncate max-w-full" title={campaign.dm_id}>` |
| `src\pages\TrainerBattlePage.tsx` | 312 | Nested <Typography> components detected. Use a single parent <Typography> or restructure components. | `<Typography variant="caption" className="font-medium mt-0.5 block text-[10px]">` |

### HEX_COLOR (10 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\atoms\Button.tsx` | 34 | Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead. | `success: "!bg-[var(--color-hp-high)] hover:!opacity-90 !text-[#052e16] shadow-[0_0_15px_var(--color-hp-high)] border-2 !border-[var(--color-hp-high)] hover:-translate-y-0.5",` |
| `src\components\organisms\CampaignNavigation.tsx` | 61 | Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead. | `{ id: 'nord', name: 'Polar Night', colorClass: 'bg-[#88c0d0]' },` |
| `src\components\organisms\CampaignNavigation.tsx` | 62 | Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead. | `{ id: 'volcano', name: 'Cinnabar Volcano', colorClass: 'bg-[#f97316]' },` |
| `src\components\organisms\CampaignNavigation.tsx` | 63 | Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead. | `{ id: 'forest', name: 'Viridian Forest', colorClass: 'bg-[#22c55e]' },` |
| `src\components\organisms\CampaignNavigation.tsx` | 64 | Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead. | `{ id: 'lavender', name: 'Lavender Ghost', colorClass: 'bg-[#a855f7]' },` |
| `src\components\organisms\CampaignNavigation.tsx` | 65 | Forbidden hardcoded arbitrary Tailwind hex color used. Use semantic classes instead. | `{ id: 'pokedex', name: 'Retro Pokédex', colorClass: 'bg-[#ef4444]' },` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 76 | Forbidden hardcoded hex color inside inline style object. Use theme variables or CSS custom properties instead. | `style={{ backgroundColor: TYPE_COLORS[t] \|\| '#a8a878' }}` |
| `src\components\organisms\compendium\CompendiumMovesTab.tsx` | 40 | Forbidden hardcoded hex color inside inline style object. Use theme variables or CSS custom properties instead. | `style={{ backgroundColor: TYPE_COLORS[m.type] \|\| '#a8a878' }}` |
| `src\components\templates\homebrew\Rulebook\ConditionClinic.tsx` | 123 | Forbidden hardcoded hex color inside inline style object. Use theme variables or CSS custom properties instead. | `style={{ backgroundColor: condition.color_hex, color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}` |
| `src\pages\Compendium.tsx` | 517 | Forbidden hardcoded hex color inside inline style object. Use theme variables or CSS custom properties instead. | `<span style={{ color: selectedAttackType !== t ? TYPE_COLORS[t] : '#fff' }}>{t}</span>` |

### RAW_BOX_SHADOW (9 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\atoms\Badge.tsx` | 52 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: 'inherit'` |
| `src\components\atoms\ProgressBar.tsx` | 34 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: barShadow,` |
| `src\components\molecules\MoveButton.tsx` | 54 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: `0 2px 8px ${typeColor}10`,` |
| `src\components\organisms\CampaignNavigation.tsx` | 238 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 230 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: 'none',` |
| `src\components\organisms\PokemonCombatCard.tsx` | 445 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: 'none',` |
| `src\components\organisms\PokemonMovesTab.tsx` | 78 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: isSelecting ? `0 0 20px ${typeColor}50` : `0 4px 12px ${typeColor}0a`,` |
| `src\components\templates\homebrew\Bestiary\steps\Step2Biology.tsx` | 303 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `'&:hover, &.Mui-focusVisible, &.Mui-active': { boxShadow: 'none' }` |
| `src\components\templates\homebrew\Bestiary\steps\Step3Stats.tsx` | 94 | Raw boxShadow used. Use MUI elevation or theme-aware Tailwind shadows. | `boxShadow: 'none',` |

### REACT_19_PATTERNS (6 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 48 | Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19). | `const [isLoadingMove, setIsLoadingMove] = useState(false);` |
| `src\components\organisms\modals\EvolutionWizardModal.tsx` | 24 | Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19). | `const [isLoading, setIsLoading] = useState(true);` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 16 | Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19). | `const [isLoadingList, setIsLoadingList] = useState(false);` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 15 | Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19). | `const [isLoadingList, setIsLoadingList] = useState(false);` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 21 | Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19). | `const [isLoadingList, setIsLoadingList] = useState(false);` |
| `src\pages\DMBattlePage.tsx` | 41 | Legacy useState for loading state found. Consider useActionState, useFormStatus, or startTransition (React 19). | `const [isLoading, setIsLoading] = useState(true);` |

### CUSTOM_MODAL_A11Y (6 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\battle\TrainerBattlePanel.tsx` | 648 | Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true"). | `<div className="absolute inset-0 bg-[var(--bg-surface)]/90 backdrop-blur-md z-45 flex flex-col items-center justify-center p-6 text-center space-y-4 animate-in fade-in duration-300 rounded-2xl border border-[var(--color-danger)]/30">` |
| `src\components\organisms\compendium\CompendiumDetailDrawer.tsx` | 24 | Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true"). | `<div className="fixed inset-0 z-50 overflow-hidden flex justify-end">` |
| `src\components\templates\homebrew\Armory\ItemForge.tsx` | 427 | Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true"). | `<div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">` |
| `src\components\templates\homebrew\Spellbook\AbilityForge.tsx` | 1122 | Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true"). | `<div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">` |
| `src\components\templates\homebrew\Spellbook\MoveForge.tsx` | 491 | Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true"). | `<div className="absolute inset-0 bg-black/50 z-50 flex flex-col items-center justify-center rounded-xl">` |
| `src\pages\Compendium.tsx` | 604 | Custom high z-index overlay wrapper lacks required accessibility attributes (role="dialog" and aria-modal="true"). | `<div className="fixed inset-0 z-50 overflow-hidden flex justify-end">` |

### LARGE_STYLE_OBJECT (5 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\atoms\Modal.tsx` | 50 | Large inline style object found (7 properties). Prefer Tailwind utility classes for component layouts. | `style={{ zIndex } as React.CSSProperties}` |
| `src\components\organisms\CampaignNavigation.tsx` | 289 | Large inline style object found (9 properties). Prefer Tailwind utility classes for component layouts. | `style={{` |
| `src\components\organisms\CampaignNavigation.tsx` | 339 | Large inline style object found (3 properties). Prefer Tailwind utility classes for component layouts. | `style={{` |
| `src\components\templates\homebrew\Rulebook\ConditionClinic.tsx` | 123 | Large inline style object found (3 properties). Prefer Tailwind utility classes for component layouts. | `style={{ backgroundColor: condition.color_hex, color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}` |
| `src\pages\TrainerManager.tsx` | 52 | Large inline style object found (4 properties). Prefer Tailwind utility classes for component layouts. | `style={{ '--mouse-x': `${mousePos.x}px`, '--mouse-y': `${mousePos.y}px` } as React.CSSProperties}` |

### FORM_HANDLING (4 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\pages\Home.tsx` | 24 | Form detected without React Hook Form + Zod. Use useForm() with zodResolver() per project standards. | `const [promptModal, setPromptModal] = useState<{ isOpen: boolean, title: string, placeholder: string, onSubmit: (val: string) => void } \| null>(null);` |
| `src\pages\Login.tsx` | 177 | Form detected without React Hook Form + Zod. Use useForm() with zodResolver() per project standards. | `<form onSubmit={handleSubmit} className="flex flex-col gap-5">` |
| `src\pages\Settings.tsx` | 152 | Form detected without React Hook Form + Zod. Use useForm() with zodResolver() per project standards. | `<form onSubmit={handleUpdateUsername} className="flex flex-col sm:flex-row items-end gap-3">` |
| `src\pages\TrainerManager.tsx` | 567 | Form detected without React Hook Form + Zod. Use useForm() with zodResolver() per project standards. | `promptModal?.onSubmit(promptValue);` |

### IMG_FALLBACK (4 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\HoverSummarySidebar.tsx` | 47 | HTML <img> tag is missing an 'onError' fallback handler. Ensure retro sprite loading has fallback options. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${hoveredPokemon.pokeball \|\| 'poke-ball'}.png`} alt="pokeball" className="w-5 h-5 rendering-pixelated" title={(hoveredPokemon.pokeball \|\| 'poke-ball').replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |
| `src\components\organisms\HoverSummarySidebar.tsx` | 51 | HTML <img> tag is missing an 'onError' fallback handler. Ensure retro sprite loading has fallback options. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${hoveredPokemon.held_item_id}.png`} alt="held item" className="w-5 h-5 rendering-pixelated" title={hoveredPokemon.held_item_id.replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 76 | HTML <img> tag is missing an 'onError' fallback handler. Ensure retro sprite loading has fallback options. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${pokeball}.png`} alt={pokeball} className="w-full h-full object-contain drop-shadow-md rendering-pixelated" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |
| `src\components\organisms\TrainerPartyRoster.tsx` | 154 | HTML <img> tag is missing an 'onError' fallback handler. Ensure retro sprite loading has fallback options. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${pokemon.pokeball \|\| 'poke-ball'}.png`} alt="pokeball" className="w-4 h-4 rendering-pixelated" title={(pokemon.pokeball \|\| 'poke-ball').replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |

### RETRO_SPRITE_PIXELATED (4 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\HoverSummarySidebar.tsx` | 47 | HTML <img> tag is missing 'pixelated' or 'rendering-pixelated' className. Ensure retro sprites use pixelated rendering. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${hoveredPokemon.pokeball \|\| 'poke-ball'}.png`} alt="pokeball" className="w-5 h-5 rendering-pixelated" title={(hoveredPokemon.pokeball \|\| 'poke-ball').replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |
| `src\components\organisms\HoverSummarySidebar.tsx` | 51 | HTML <img> tag is missing 'pixelated' or 'rendering-pixelated' className. Ensure retro sprites use pixelated rendering. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${hoveredPokemon.held_item_id}.png`} alt="held item" className="w-5 h-5 rendering-pixelated" title={hoveredPokemon.held_item_id.replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |
| `src\components\organisms\modals\EditPokemonModal\EditPokemonProfile.tsx` | 76 | HTML <img> tag is missing 'pixelated' or 'rendering-pixelated' className. Ensure retro sprites use pixelated rendering. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${pokeball}.png`} alt={pokeball} className="w-full h-full object-contain drop-shadow-md rendering-pixelated" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |
| `src\components\organisms\TrainerPartyRoster.tsx` | 154 | HTML <img> tag is missing 'pixelated' or 'rendering-pixelated' className. Ensure retro sprites use pixelated rendering. | `<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${pokemon.pokeball \|\| 'poke-ball'}.png`} alt="pokeball" className="w-4 h-4 rendering-pixelated" title={(pokemon.pokeball \|\| 'poke-ball').replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />` |

### HEADING_HIERARCHY (1 occurrences)

| File Path | Line | Message | Code Snippet |
|---|---|---|---|
| `src\components\organisms\HoverSummarySidebar.tsx` | 21 | Heading level jump detected (<h3> after <h0>). Maintain proper sequential hierarchy. | `<h3 className="text-lg font-bold text-[var(--text-core)] relative z-10 flex items-center gap-2">` |

