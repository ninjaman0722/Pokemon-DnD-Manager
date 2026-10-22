# DOCS/design: index

This folder holds a read-only design audit of pokemon-dnd-app, produced in October 2026. Nothing in `src/` was changed.

| File | What it is |
|---|---|
| `AUDIT.md` | The style census across every route and modal, a list of issues per page, and the top 15 issues |
| `census.json` | Clustered values per category (distinct counts, top values, one-off outliers with route and selector), plus the decoration list and sprite sizes |
| `raw/*.json` | Per-capture computed-style dumps: surfaces, controls, badges, images, decorations, text |
| `screens/<route>_<1280\|390>.png` | Screenshots of the live app (DM and player accounts) |
| `SYSTEM.md` | The design system proposal: tokens, components and the lint ratchet |
| `../../scripts/check-design-tokens.mjs` | The lint ratchet (moved out of `proposed/` and wired into `npm run lint`). It reported 861 ad-hoc hits in 81 files at f493af4 |
| `mock-a-conservative.html` | Trainer Manager, direction A |
| `mock-b-strong-fit.html` | Trainer Manager, direction B |
| `mock-c-divergent.html` | Trainer Manager, direction C |
| `screens/mocks/` | Each mock in dim and light mode, at 1280 px and 390 px |

Open a mock straight from disk. Toggle *Nord · dim* / *Nord · light* in the corner, or add `?mode=light` to the URL. The mocks use the app's real nord theme values from `src/index.css` and live PokeAPI sprites. They show the *dddd* trainer with Bulbasaur and Venusaur; levels, stats and moves are sample data.

## The three directions

**Surface archetype for the page:** *Operate*. The DM picks a trainer and acts on their party. *Inspect* (one Pokémon's details) is the secondary surface.

| | A · Conservative | B · Strong-fit | C · Divergent |
|---|---|---|---|
| Idea | Today's three columns, made consistent | A list → table → inspector workbench | A trainer switcher, a 6-pod party belt, details in place |
| Party | Fixed-height tiles; one "+ Add Pokémon · 4 slots free" tile instead of 4 empties | One row per Pokémon, all the same height; a single "Add" row | Six pods like the games' party screen; empty pods are quiet dashed outlines |
| Summary | The right column shows the **selected** Pokémon (no hover) | An inspector with stats, moves and actions; a bottom sheet on phone | Stats and moves open under the belt |
| Time / weather | Labelled selects in the trainer column | Labelled field chips in the page header | Labelled field chips in the trainer hero |
| Sprites | Showdown GIF in a 104 px well | Showdown GIF in a 60 px row; large in the inspector | The largest: pods 190 px tall on desktop |
| Phone | Columns stack; trainers become a horizontal strip | Rows become compact cards; the inspector becomes a sheet | A 3×2 belt; the switcher scrolls |
| Effort | Small: Card, Tag, TypeBadge and the tile only | Medium: a new PokemonRow and Inspector | Larger: new navigation and in-place detail |

### Slop diagnostic (claude-design, 10 tells)

| Mock | First draft | What fired | Repair | Final |
|---|---|---|---|---|
| A | 3/10 | Accent rail carried over from today (4); 4 identical empty tiles as filler (3); emoji nav icons | Removed the bar; collapsed the empties into one "4 slots free" tile; lucide-style icons | 1/10 (Inter kept on purpose as the app's chosen font) |
| B | 2/10 | Accent rail on the selected row (4); big HP number in the inspector (6) | Selection is a raised background plus a primary outline; HP is a bar plus plain text; Figtree instead of Inter | 0/10 |
| C | 3/10 | Centred hero (8); huge ₽ number (6); frosted switcher (5) | Left-aligned hero with field state on the right; wallet as a tag; flat switcher | 0/10 |

All three share the same tokens (`SYSTEM.md` §1–7): flat panels, 4 radii, one tag style, one type-pill style with on-colour contrast, 44 px controls, labelled selects, tabular numbers instead of mono, and fixed-height party items.

## Decision (Kendon, 2026-10-16)
The Trainer Manager layout mixes the three mocks:
- **From B (the base):** the roster list on the left, labelled Time/Weather controls in the page header, and the detail panel on the right. On phones the detail panel becomes a bottom sheet.
- **From C, the party:** big party slots with HP bars and drag to reorder, in place of B's party table.
- **From C, the move rows:** each row shows category, power and accuracy, plus PP.
- **From A:** Edit and Move to PC are always visible, never only on hover.
- **Sprites:** classic pixel art only (SYSTEM.md section 7). Never the modern 3D sprites the mocks used in their tiles.

## Built (2026-10-16)
The mixed layout is live on `/dm/manager`. Screenshots before and after (1280 / 390, nord dim and forest light, plus the phone bottom sheet) are in `screens/layout/`.
- **Header:** title and campaign name; labelled Time and Weather selects (the label sits inside the control); DM Tools; Start Encounter.
- **Roster (B):** search, categories, one row per trainer with six party-health dots (filled by HP colour, hollow when empty). On phones it is a chip strip plus a button that opens the full list.
- **Party (C):** `PokemonTile` slots with ball, held item, Lv tag, trimmed pixel sprite, types, status, HP bar. Drag a tile onto another to swap (it goes through `usePokemonSlotMove`, the same as click-to-move and the PC box). Edit and PC are always visible on each tile (A). Free slots collapse into one "Add Pokémon · N slots free" tile.
- **Detail panel (B, with C's move rows):** `PokemonDetailPanel` shows the selected Pokémon, defaulting to the first party member: hero sprite, tags, HP, nature/ability/item/status, stats, `MoveRow`s (name, category · power · accuracy, type, PP), and Edit / Reorder / Move to PC / Release. On phones tapping a tile opens it as a bottom sheet; Reorder picks the Pokémon up so a tap places it (touch reorder).
- **Sprites:** the `Sprite` atom takes `slot="icon|tile|hero"`, trims `front_default` to its opaque box once per URL (`utils/spriteTrim.ts`) and scales by whole numbers with `pixelated` (tiles cap at 2× so species keep their relative size). The icon slot uses the Gen VII menu icon. Used everywhere a Pokémon is drawn.

## Rollout progress
Each page is one commit; before/after screenshots (1280 / 390, default theme and forest light) are in `screens/rollout/<page>/`.

Done:
- Trainer Manager polish (fffa339)
- DM battle (62ec644)
- Player battle (3804edf)
- Drag fix: the dragged sprite floated cells away from the cursor (a181eae)
- PC box: slots are `BoxSlot` cells (filled = panel well with the tile sprite, empty = quiet dashed outline, selection and drop targets = primary border); box header is a rename button plus prev / next / add icon buttons; Sort / Wallpaper / Select are one row of secondary buttons; the sort, wallpaper and paintbrush bars share `molecules/PCBoxToolbar` (labelled selects, Cancel + one primary action, a 44px Reset menu); wallpapers and painted slots are flat tints (no gradients, blur or shadows), badges are lucide icons, not emoji; the party strip is a SectionHeader plus the same cells; native drag between box and party (same handler as tap-to-move)
- Compendium: PageHeader (no emoji; back icon = the old Exit) and the underline Tabs (sentence case, no shadowed uppercase pills); Filters panel with a segmented Source control and labelled selects; the Types picker uses TypeBadge buttons; the DM note is a quiet well (no rail). Pokémon cards are fixed-structure tiles (meta row, tile sprite, name, types) with labelled 44px Team ban / Wild ban toggles instead of 22px T/W circles; Items / Moves / Abilities share `EntryRow` + `BanToggles` (the toggles were clickable divs nested in a button, unreachable by keyboard). Detail drawer: flat header (back, name, cry, # / genus / types), hero sprite well (`slot="hero"` filling it), underline Tabs, label/value grid, flat evolution tree, learnset rows with Tags, DM overrides as wells. Conditions / Environments / Types / Compare / Moderation use SectionHeader, panels and Tags. Fixes: the Types tab's unwired "Move Category" select is gone; Moves no longer badge every move as Normal when its type isn't loaded
- Homebrew shell (all forges): PageHeader + underline Tabs (were uppercase tracked tabs); Spellbook / Rulebook sub-sections use the segmented Tabs (were filled buttons, two of them recoloured red / green); `HomebrewWorkspace` (every forge) gets a flat header (title + description, Duplicate / Save), a sidebar with a segmented Campaign / Official base switch, 44px rows with displayName labels and an icon-button delete, a neutral draft line instead of the green success banner with emoji, a flat loading overlay; forge titles lose their emoji; leftover inset shadows, 2px borders, tracked uppercase and 11px text in the forge bodies swapped for tokens
- Homebrew forge bodies + rule builder: every forge form (Move, Ability, Item, Type, Condition Clinic, Environment, Trainer Skill) is built from `molecules/FormSection` (`FormSection` = text-section title + one-line description over a 1px rule, `FieldGroup` = a well with a card title, `ToggleChip` = aria-pressed chip). The big h3s with coloured icons (Core Combat Math, Static Math Modifiers, VTT Preview...) are gone; sidebar notes are quiet FieldGroups; numbers use tabular-nums not mono; Move Forge's priority stepper is two 44px labelled icon buttons, range type the segmented Tabs, AoE a real Checkbox (was a fake toggle); Type Forge matchups and status immunities are ToggleChips (picked = TypeBadge + primary border, not six recoloured button styles), its preview a real TypeBadge; Environment kinds and Trainer Skill types are segmented Tabs; Condition Clinic's colour swatch has a real `<label for>` and its preview uses the type-badge contrast rule. DynamicRuleBuilder: rule blocks are flat panels with a "Rule N" title and a 44px remove button, steps are a When / If / And / Do / Then label column (stacks on phones) instead of coloured icon squares, parameter wells with sentence-case labels (long PS labels wrap; they overflowed at 390), ghost "Add …" buttons instead of 28px uppercase coloured pills, a dashed "Create New Rule Block" target. Fix: AutocompleteInput's chevron sat outside the input box (its padding was on the root)
- Bestiary: the dashboard and the editor use the forge header pattern (text-section title + description, Cancel / Publish; no emoji h1s). Species cards are fixed-structure panels (hero sprite well via the `Sprite` atom, name, TypeBadges, a label/value grid in tabular-nums, Edit / Delete as action + danger) instead of a dotted banner with a 4px-ringed circle, colour-coded mono numbers and 10px tracked labels; the empty state is a left-aligned EmptyState. Editor: a numbered step nav (44px rows, raised + primary border when current, a horizontal strip on phones; no greyscale/opacity on later steps), the live preview as a panel with the hero sprite and a label/value grid, a "Step N of 5" footer instead of dots. Steps share `StepHeader` and `FieldGroup`: Biology's speeds are one checkbox-row helper, the catch simulator is a plain FieldGroup (no "VTT MATH SIMULATOR" corner ribbon, emoji, coloured toggles or 30px glowing number); Base stats lose the per-stat icons and top bars; Learnset rows are 44px with labelled remove buttons (were 12px X's, hover-only on desktop) and a Lv Tag; Evolution uses FormSections with labelled 44px remove buttons. Screens in `screens/rollout/bestiary/`
- Player views (checked from the player account): the bag (`InventoryGrid` + `ItemCard`, shared with the DM's Trainer Manager bag) gets labelled pocket chips (every pocket shows its name, the current one raised with a primary border instead of a filled primary pill with a shadow), item cards with a card title, a category Tag (was tracked uppercase 10px), tabular quantity with a label, and a 44px "Show actions" chevron; Use / Give only render when the card is open (they sat collapsed but still focusable); the empty pocket is a lucide EmptyState (was a 48px emoji), the DM's add row a labelled quantity field and an always-visible Add button (was hover-only), the target picker lists icon-sprite rows with "Lv 16 · 49/49 HP" and Able / Unable tags, titled "Use Potion on…". Party tiles: "Summary" as a secondary button (was a full-width primary "View Advanced Summary" on every tile, competing with Join Battle). Trainer tab, PC box and the Compendium as a player were already on the system (re-checked). The player's own-Pokémon summary is the Edit Pokémon modal (next batch)
- Home and Settings: Home gets a PageHeader ("Campaigns") and SectionHeaders with counts instead of 30px h1s with a red shield / blue user icon; campaign cards are fixed panels (card title, player count as meta text, a 44px labelled settings button, a copyable mono ID chip with a 44px copy button, Enter / View sheet / Leave); Create and Join are dashed add-target cards with a title and labelled input (Join is secondary, not a second filled colour); the campaign settings modal uses a 44px checkbox row and Cancel as secondary. The signed-out landing loses the ambient blur blobs, version pill, gradient hover, glowing gamepad and lifting button: a plain title, four feature rows and a "Sign in" panel (not re-shot: the headless session can't sign out without losing its login). Settings: PageHeader with the back icon (was a circle button), one panel per setting with a SectionHeader, real `<label for>` on every input (they were unlabelled `<label>`s), icons through the Input atom's `startIcon`, errors as a role=alert line instead of a tinted MUI Alert, no blur blobs

- Battle Setup (53af3f9 + visual pass): the header is a PageHeader with the numbered step list as its actions (sentence case, 28px chips; labels hidden under `md`); every step is panels with SectionHeaders; encounter type is the segmented Tabs, trainers and the raid multiplier are ToggleChips, field selects are labelled, hazards are 44px checkbox rows. Visual pass: the party picker's tile sprites sat 1× in an 80px box (Charmeleon read as an icon), now a 112px box at the tile scale; the "Slot N" tag sat on top of the sprite, now in its own row so every tile is the same height; headings in sentence case ("Select player Pokémon", "Brock's party", "Wild opponents", "Uneven teams"); the empty step-2 state lost its italics, centring and slide-in animation; dead side-accent code removed

- Catch screen (`CatchAssistantModal`): plain "Catch Pikachu" title (was "🔴 Catching Assistant:"); the wild Pokémon is a hero-sprite well beside its name, a Lv Tag, TypeBadges, StatusTag and the HP bar (was a tile sprite with mono "HP 9/34 (26%)" / "Status: Asleep" lines); the d20 target is a well with a primary border, a "Roll a d20" label, "4 or higher catches Pikachu" and the number at title size (was a 56px/900 monument with 🎲, and "GUARANTEED CATCH 🌟" in uppercase); the DC breakdown is a divided label/value list in tabular-nums (was mono bold); the capturer select has a real `<label for>` and no 🧑 in options; ball rows show the ball's item sprite, raised + primary border when picked (was a 20% primary fill), multipliers in tabular-nums; Cancel / "Caught it" are standard 44px buttons. Screens via the mount-a-component recipe (a wild battle isn't needed)

- Evolution wizard (`EvolutionWizardModal`): plain "Evolve Eevee" title with a one-line description (was a sparkle icon + "Evolution Ready!"); each option is a flat panel (card title, hero sprite in a 176px well, a Requirements label over check-mark rows in sentence case: "Use Thunder Stone", "Level 16 or higher", "Friendship 220 or higher", the primary "Evolve into Jolteon" pinned to the bottom so cards in a row match) instead of primary-bordered elevated cards with primary-coloured requirement chips and lowercase species; loading is an inline spinner row (was a 48px spinner with tracked "ANALYZING DNA..."); the empty states are a dashed note, left-aligned. The condition evaluation moved out of an IIFE in the JSX (behaviour unchanged)

Next:
- Add/Edit Pokémon modals, final consistency sweep
