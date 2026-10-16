# Visual consistency audit (October 2026)

This is a read-only audit. No source files were changed.

**How it was measured.** I drove the real app in Chrome with two accounts: the DM (`dev@dev.dev`, campaign *QA Kanto Run*) and the player (`playerdev@dev.dev`). Each page was captured at 1280 px and at 390 px phone width. That gave 61 captures: every route, every tab inside a route, and the main modals. The theme was nord in dim mode, which is the default; one roster capture each was also taken in light and deep mode.

For each capture an in-page script read the computed styles of every visible:
- surface (cards, panels, modals, list rows);
- control (buttons, inputs, selects, tabs);
- badge or pill;
- text node;
- image;
- decoration (thin bars, gradients, one-sided borders, pseudo-elements).

Elements are de-duplicated by class signature, so 400 compendium rows count once. Counts therefore mean "distinct styles in the code", not "number of elements".

- Raw data, one JSON per capture: `raw/`
- Clustered numbers and outliers, with route and selector: `census.json`
- Screenshots: `screens/<route>_<width>.png`

The *dddd* trainer from Kendon's screenshot is not in the QA campaign, so on the Trainer Manager page Brock (Charmeleon and Beedrill) stands in for him. The mocks in this folder use dddd, Bulbasaur and Venusaur.

---

## 1. Headline numbers

| Category | Unique styles | Distinct values (the worst ones in bold) |
|---|---|---|
| Cards / panels | 81 | **11 shadows**, 8 radii, **17 paddings**, 9 border patterns, **16 backgrounds** (panel/surface at /100, /80, /50, /40 and others), 3 backdrop blurs |
| Buttons | 28 | **8 heights** (30, 32, 34, 36, 44, 48, 52, 54), 7 radii, 7 font sizes, 5 weights, 2 cases, **3 font stacks**, 14 paddings |
| Tabs / segmented controls | 10 (6 different tab bars) | 4 heights, **6 radii**, 3 sizes, **3 cases** (UPPER, Title, capitalize) |
| Badges / pills | 21 | **10 heights** (16–30 px), 5 radii, 6 font sizes (9–18 px), 5 weights, **7 letter-spacings**, 9 paddings, 5 shadows |
| Type badges specifically | – | **4 separate implementations** (see §2.6) |
| Text | 172 | **13 sizes**, 6 weights, **17 letter-spacings**, **26 line-heights**, 3 font stacks |
| Pokémon sprites | – | **12 rendered sizes** (32, 51, 58, 64, 67, 71, 80, 96, 113, 128, 192, 288 px), all from the same 96 px `front_default` PNG |

Code-level counts (grep over `src/**/*.tsx`, atoms excluded):

| Pattern | Count |
|---|---|
| Ad-hoc `shadow-*` classes outside atoms | **219 in 61 files**: `shadow-[var(--shadow-card)]` ×85, `shadow-inner` ×46, `shadow-md` ×37, `shadow-sm` ×35, `shadow-2xl` ×19, `shadow-lg` ×18, `shadow-xl` ×6 |
| `rounded-*` outside atoms | **408**, using 7 steps: sm, md, lg, xl, 2xl, 3xl, full |
| Arbitrary pixel font sizes | `text-[10px]` ×119, `text-[9px]` ×38, `text-[11px]` ×17, `text-[8px]` ×3 |
| `tracking-*` | 174 uses, 6 values |
| `font-mono` | 134 uses, with no rule for when |
| Lines containing emoji (headings, buttons) | ~85 |
| `<Card>` usages | 135, with 4 variants; callers still add their own shadow and border on top |

**Fonts are not loaded at all.** `--font-display: "Inter"` and `--font-mono: "Fira Code"` are declared in `index.css`, but there is no `@font-face` and no font `<link>`. On a machine without those fonts installed, which includes this one and almost every phone, they fall back to system sans and system mono. Tailwind's own `ui-sans-serif` stack, which sits on `<html>`, is also in play: 16 of 28 button styles resolve to it rather than to `--font-display`. So there are three font stacks, and two of the fonts are never fetched.

---

## 2. Where the inconsistency comes from

### 2.1 Elevation: there is no single rule for which surfaces get a shadow
- `Card` gives `panel` a `--shadow-card` and `surface` an `inset` shadow (`shadow-inner`). `ghost` and the dashed cards get no shadow. `glass` gets `--shadow-glass` plus a blur.
- Callers then add `shadow-lg` (party cards), `shadow-xl` (HoverSummarySidebar), `shadow-2xl shadow-black/60` (Modal) or `shadow-md` (the action button).
- The result on Trainer Manager:
  - the left and centre panels: drop shadow;
  - the right Summary panel: a different, bigger drop shadow (`shadow-xl`, /80 plus a blur);
  - party cards: inset shadow plus `shadow-lg`;
  - empty slots: none;
  - trainer list rows: none.

  That is the "shadows behind some cards but not others" Kendon saw.
- 11 distinct shadows in total, including 3 one-off outliers:
  - `0 20px 25px -5px` on the Summary panel (`dm-manager-*`);
  - `0 25px 50px -12px` in the player summary modal;
  - an inset shadow on the "HAZARDS: NONE" chip (`dm-battle`).

### 2.2 Decorations stand in for hierarchy
| Decoration | Where | Selector |
|---|---|---|
| 4 px primary bar on the top edge | Trainer list panel and trainer header only (**not** the Summary panel) | `TrainerListSidebar.tsx:63`, `TrainerProfileHeader.tsx:36` |
| 4 px gradient bar, hidden at 50 % opacity | Home campaign cards (red→ember for DM, primary→frost for player) | `Home.tsx:217`, `Home.tsx:308` |
| 8 px gradient bar | Player Trainer card | `player-trainer` |
| `border-t-4` primary | PC box "Active Roster" strip | `PCBoxGrid.tsx:612` |
| `border-l-4` left rail | "DM Rules Override", Condition Clinic, Skill Tree, Ability Forge, Type Forge, Environment Forge | `CompendiumFilters.tsx:120` and 5 homebrew pages |
| Gradient text | "Trainer Manager" and "Encounter Setup" titles only | `h1.text-transparent.bg-gradient…` |
| Grid and dot pattern overlays | Summary panel header, sprite wells | `HoverSummarySidebar.tsx:28,43` |
| Emoji in headings | ⚙️ DM Tools, 🎒 Campaign Compendium, 📖 Spellbook Lab, 🧬 Homebrew Bestiary, 🏥 / 🏕️ / 🔋 in DM Tools, ✏️ / ⚔️ on battle buttons | many |

The "weird bar above dddd" is the `TrainerProfileHeader` bar. It is 4 px tall and spans the full width of the centre panel. Its corners are clipped by the panel's 16 px radius but its own corners are square, and the third panel has no matching bar.

### 2.3 Type and case
- **13 font sizes.** Labels alone use 9, 10, 11 and 12 px. Headings use clamp() values (21.6, 28, 38.5 px…) that change with the viewport, so the same heading level renders at different sizes on different pages.
- **17 letter-spacings.** `tracking-wider` and `tracking-widest` are mixed on labels of the same role. For example, "PLAYERS" uses `widest`, "SELECT GROUP" uses `wider`, and "BACK TO LOBBY" is 1.4 px.
- **Case** is decided per component:
  - Compendium tabs are UPPERCASE; Trainer Manager tabs are Title Case; homebrew top tabs are UPPERCASE while its sub-tabs are Title Case.
  - "Sort Wizard" and "Wallpaper Designer" are Title Case, but "SELECT GROUP" in the same toolbar is UPPERCASE.
  - Battle "MANAGE" and "ACTION" are UPPERCASE.
  - Data shown raw: the natures "modest" and "jolly", the nickname "charmeleon", the filter "all/official/homebrew" (lowercase in source, capitalised by CSS in one place only).
  - "Party (6 Max)" against "Active Party" against "Player Party" for the same concept.
- **Mono** (`font-mono`, 134 uses) appears on:
  - "Lv. 16", but only in some places;
  - HP numbers on cards, but not in the editor;
  - the "₽ 0" wallet;
  - room IDs, the combat log, the "Round 4" counter, "Pwr: —".

  It reads as random because there is no rule for it.

### 2.4 Controls
- **Button heights:** 44 (the Button atom), 48, 52 and 54 (MUI sizes leaking through), 34 (the type-chart chips), 30 ("Reset Calculator"), 36 and 40 (PC box arrows).
- **Button radii:** 12 px (the atom), pill (the theme and user buttons), 16 px (compendium ability rows), 8 px (the inventory "Search" pocket), 6 px (homebrew "Official Base" segment), 4 px and 0 px (the battle top bar).
- **Selects without labels:** Trainer Manager "Day" / "Clear" and Battle "Clear" / "No Terrain" / "No Room". The `aria-label` falls back to "Select option".
- **Six tab bars, six looks:**
  1. Trainer Manager: rounded-top folder tabs with a coloured icon;
  2. Compendium: uppercase pills with a shadow;
  3. Homebrew top tabs: uppercase with an underline;
  4. Homebrew sub-tabs: a filled segmented control;
  5. Pokémon editor: uppercase with a bottom-border tab;
  6. Player: a bottom nav.
- **Disabled buttons look identical to enabled outline buttons** at 50 % opacity: Settings "Save Username" and Battle Setup "Next Step".

### 2.5 Sprites
- Every Pokémon image is the 96×96 `sprites/pokemon/<id>.png`. The creature fills only about 40–60 % of that canvas, so at the rendered sizes it looks tiny:

  | Place | Rendered | Creature height |
  |---|---|---|
  | DM battle cards and turn-order chips (`dm-battle`) | 32 px | ~14 px |
  | Party cards (`dm-manager-roster`) | 64 px | ~30 px |
  | Summary panel (`HoverSummarySidebar`) | 96 px `scale-[2]` = 192 px, inside a box that is mostly empty | – |

  That is the "tiny menu-icon sprite in a big empty card".
- 12 different rendered sizes exist. Nothing chooses a better source, such as `other/official-artwork` (475 px) or `other/home` (512 px), when the slot is large.
- The Poké Ball overlay is a raw `<img>` at 16 px in one place and 20 px in another.

### 2.6 Type badges: 4 implementations
| Where | Style |
|---|---|
| `TypeBadge` atom (compendium list, moves list) | pill, `px-2.5`, 10/12 px, wider tracking, `shadow-sm` |
| `Badge variant="type"` (Summary panel, editor) | pill, 22 px tall, 9 px, black weight, widest tracking, `border-black/10` |
| Compendium Types tab | `rounded-xl`, `px-3 py-1`, 12 px, white text |
| Editor move cards | `rounded`, `px-1.5`, 9 px, with a coloured shadow |

Contrast: `TYPE_COLORS` puts `!text-white` on every type, so light types fail AA. White on Grass (`oklch(0.74 0.16 135)`), Electric (0.85), Ice (0.83), Ground (0.80), Bug (0.75), Fairy (0.75) and Steel (0.75) is roughly 1.6–2.3:1. Each pill also casts its own coloured shadow (`shadow-type-*/25`), which shows up as 5 extra shadow values in the census.

### 2.7 Layout
- **Unequal card heights in a row.** Party cards with a held item, a status badge or the player's "View Advanced Summary" button are taller than the rest. The DM's Edit/Remove row slides up on hover only, so a touch user never sees it, and a hovered card looks different from its neighbours.
- **"Lv. 5" floats** in the middle of the card's left column, centred against a 64 px sprite, far from the name above it.
- **Three panels whose tops don't line up.** The Trainer Manager columns start at the same y, but the left and centre panels have a 4 px bar and the right one doesn't. The right panel is 70 % empty, holding "HOVER AN ENTITY TO VIEW DETAILS", which never appears on touch.
- **Empty states use four different patterns:**
  1. a big centred icon plus an h2 ("No Trainer Selected");
  2. dashed slots with "+ EMPTY SLOT";
  3. italic mono ("No actions logged yet...");
  4. italic sans ("No custom moves yet.").

---

## 3. Per-page issues seen in the screenshots

**Home** (`home_1280`, `home_390`)
- The DM and player campaign cards hide their gradient top bars at 50 % opacity until hover.
- "1 PLAYERS" is not pluralised correctly and uses its own `rounded-lg` 16 px chip.
- The two "create/join" boxes are large dashed areas mostly made of padding.
- The section icons are red (DM) and blue (player) with no meaning given.
- At 390 px the "(DM)" heading wraps under itself.

**Trainer Manager**
- Roster (`dm-manager-roster_*`):
  - all the points in §2.1, §2.2 and §2.7;
  - the page subtitle is 21 px bold, nearly as loud as the title;
  - "BACK TO LOBBY" is an uppercase text link while every other back control is an icon button;
  - the left panel's "New Category" button is a different height from "Add Trainer";
  - on phone the three panels stack, so the Summary panel lands at the bottom, and four full-width "EMPTY SLOT" boxes push the content down by 600 px.
- PC Boxes (`dm-manager-pcboxes_1280`):
  - box slots are dashed squares with a scalloped (dotted) inner border;
  - the toolbar mixes Title Case pill buttons with an UPPERCASE outline button;
  - the Active Roster strip has its own `border-t-4` accent.
- Inventory (`dm-manager-inventory_1280`):
  - the pocket tabs are icon-only with no labels, all with the same Poké-Ball-like silhouette;
  - the "x" before the quantity is a 10 px grey letter;
  - the category text is uppercase with wide tracking, the description is 12 px;
  - the bottom add-item row puts "x 1" in a different box style.

**Battle Setup** (`battle-setup_*`)
- The step header uses gradient text.
- The selected "Player vs Trainer" fills with the secondary (mauve) colour while everything else uses primary.
- The sticky Back / Next footer is a full-bleed bar that is visually heavier than the cards above it. (In the full-page screenshot it sits in the middle of the page because the capture stretches the viewport.)
- The step labels are 10 px uppercase.

**DM Battle** (`dm-battle_*`)
- The top bar has three unlabeled selects ("Clear", "No Terrain", "No Room").
- "RESOLVE ROUND ACTIONS" is a red-to-ember gradient button with dark text and poor contrast.
- "PLAYER PARTY" and "ENEMIES" are 36 px uppercase coloured titles, louder than the page title.
- 32 px sprites sit inside 64 px boxes.
- The combat log empty state is italic mono.
- At 390 px the round counter "4" overlaps the "No Terrain" select.

**Compendium** (`compendium-*`)
- The emoji title "🎒 Campaign Compendium".
- The tab pills cast a shadow.
- "Refine Search" uses a 28 px heading inside a sidebar.
- "DM Rules Override" has a left rail.
- In the cards, sprites render at 80 px while Venusaur and Charizard visibly overflow and look bigger.
- The T/W toggles are 22 px unlabeled circles.
- Cards with one type are shorter than cards with two, so names misalign row to row.
- Moves (`compendium-moves_1280`) scrolls horizontally at 1280.

**Homebrew** (`homebrew-*`)
- Emoji titles (🧬, 📖).
- Three tab levels with three styles.
- "Creating New Custom Move Draft" is a green success-styled banner for a neutral state.
- "VTT Math Preview" uses a highlight-yellow heading.
- The Condition Clinic "Badge colour" field is an unlabeled swatch.

**Settings** (`settings_*`)
- The inline Save buttons are disabled until you edit a field, but a disabled outline button is only the outline style at 50 % opacity. They read as broken rather than as waiting for input.
- Card titles are 18 px against 28 px elsewhere.

**Player** (`player-*`)
- The bottom nav's active bar is a 32 px `rounded-b-full` nub: a fourth tab-indicator style. In `player-trainer_1280` it shows on two tabs, but that is a capture artefact: CSS transitions were frozen in the headless tab, and the code (`TrainerBattlePage.tsx:401`) is correct.
- The Trainer card has an 8 px gradient bar.
- Gym badge placeholders are 96 px dashed circles with "?".
- The "TRAINER" chip is square `rounded-sm` here and a pill on the DM side.
- Party cards on the player side carry a full-width primary "View Advanced Summary" button in each card. That gives six identical loud buttons.

**Modals** (`modal-*`)
- DM Tools: three sections with emoji headings, each button repeating its heading ("Pokémon Center Heal" → "🏥 Pokémon Center Heal (All Pokémon)").
- Add Pokémon: a glass panel with a blur behind it.
- Pokémon editor:
  - "FRIEND." is abbreviated;
  - the HP row puts an input, "/49" and a "Use Item..." select on one line at mismatched heights;
  - the sprite well uses a dashed border;
  - the move cards' "Pwr: —" is mono.

---

## 4. Top 15 issues, ranked by how often you see them

1. **No elevation rule.** There are 11 shadows, and 219 ad-hoc shadow classes override `Card`. Neighbouring surfaces on one page get different shadows.
2. **Accent bars and rails used as decoration.** 4 px top bars on 2 of the 3 Trainer Manager panels, gradient bars on Home and the player card, `border-l-4` rails on 7 cards, `border-t-4` on the PC strip.
3. **Sprites far too small for their slots.** The 96 px canvas is mostly transparent: 32 px battle cards, 64 px party cards, a mostly empty 192 px summary well. There are 12 rendered sizes and only one source.
4. **Fonts never load,** and there are 3 font stacks (Inter, `ui-sans-serif`, Fira Code). What renders depends on the device.
5. **Mono has no rule.** It is used 134 times for levels, HP, money, IDs, logs and "Pwr", but not consistently.
6. **Case is chosen per component:** UPPER, Title and lowercase data ("modest", "charmeleon") all appear, and the same toolbar mixes them.
7. **Party cards in one grid have unequal heights,** and the Edit/Remove row is hover-only, so it is hidden on touch.
8. **Four type-badge implementations** that differ in height, radius, weight and shadow.
9. **Six tab-bar designs,** one per page.
10. **Eight button heights and seven button radii.** MUI sizes leak through the atom.
11. **Unlabeled controls:** the weather/time/terrain/room selects, the T/W toggles, the inventory pocket icons, the colour swatch.
12. **Thirteen text sizes and seventeen letter-spacings.** Clamp() headings change size per page; labels range from 9 to 12 px.
13. **Emoji used as heading icons** (about 85 lines), next to lucide icons in the same headers.
14. **Four empty-state patterns,** and "hover to view" panels that never fill on touch.
15. **Page headers differ on every route:** gradient title plus a bold 21 px subtitle (Trainer Manager), emoji plus a 48 px title (Compendium), a centred stepper header (Setup), no header (Battle), a back-circle header (Settings).

Smaller items:
- "1 PLAYERS";
- the round counter overlapping the terrain select at 390 px;
- Compendium Moves scrolling horizontally at 1280.
