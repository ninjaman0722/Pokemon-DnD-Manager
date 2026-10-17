# Design system proposal

This proposal is derived from the census in `AUDIT.md` and `census.json`. Its aim is a small fixed set of tokens and components so that every page is assembled from the same parts. Two rules hold throughout:

- **Colours stay theme variables** in `src/index.css`. All 5 themes × 3 modes keep working.
- Only the *geometry* tokens are new (elevation, radius, spacing, type, control height, sprite size). They are added to `@theme` once, and atoms are the only place that uses them directly.

The census numbers show why each set is the size it is:

| Category | Today | Proposed |
|---|---|---|
| Shadows | 11 | 2, plus a focus ring |
| Radii | 8 on surfaces, 7 on buttons | 4 |
| Card / panel paddings | 17 | 3 |
| Button heights | 8 | 2 |
| Badge styles | 21, including 4 type-badge styles | 3 |
| Text sizes / letter-spacings / line-heights | 13 / 17 / 26 | 6 / 2 / 6 |
| Font stacks | 3, none loaded | 1 sans (self-hosted) plus 1 mono for identifiers only |
| Rendered sprite sizes | 12 | 4, each paired with a sprite source |

---

## 1. Surfaces and elevation

**The rule: cards never cast shadows. Only things that sit above the page do.** Depth inside the page comes from the three background steps the themes already define, plus a 1 px border. Applied strictly, this one rule removes Kendon's "shadows behind some cards but not others".

| Level | Use | Background | Border | Shadow |
|---|---|---|---|---|
| **Page** | the app background | `--bg-surface` | – | – |
| **Panel** | page columns, cards, modal body | `--bg-panel` | 1px `--border-subtle` | none |
| **Well** | content inset inside a panel: sprite wells, stat blocks, input backgrounds, list rows at rest | `--bg-surface` | 1px `--border-subtle` | none (the inset `shadow-inner` goes) |
| **Raised** | hover or selected row and tile, active tab, chip background | `--bg-raised` | 1px `--border-subtle`, or `--color-primary` when selected | none |
| **Pop** | menus, popovers, toasts, a sprite being dragged | `--bg-panel` | 1px `--border-subtle` | `--shadow-pop` |
| **Overlay** | modals, drawers, bottom sheets | `--bg-panel` | 1px `--border-subtle` | `--shadow-overlay` |

These are the new tokens, added to `:root` and overridden in each `[data-mode="light"]` block. They replace `--shadow-card` and `--shadow-glass`, which are kept as aliases until callers migrate:

```css
--shadow-pop:     0 8px 24px -6px rgb(0 0 0 / 0.45), 0 2px 6px -2px rgb(0 0 0 / 0.3);
--shadow-overlay: 0 24px 64px -12px rgb(0 0 0 / 0.6);
--focus-ring:     0 0 0 2px var(--bg-panel), 0 0 0 4px var(--color-primary);
/* light mode */
--shadow-pop:     0 8px 24px -8px rgb(0 0 0 / 0.18), 0 1px 3px rgb(0 0 0 / 0.08);
--shadow-overlay: 0 24px 64px -16px rgb(0 0 0 / 0.28);
```

**Dropped:**
- backdrop blur on panels (`glass`);
- `/80`, `/50` and `/40` translucent panels (6 of the 16 census backgrounds);
- decorative bars and rails: the `h-1` top bars, the `border-l-4` and `border-t-4` accents, gradient text, the pattern overlays.

Emphasis comes from a heading, a `--color-primary` selected border or a tag. The one place a colour stripe carries information is the side colour in battle (player vs enemy), and there it is a 1px `--color-primary` / `--color-danger` border on the whole card.

## 2. Radius scale

Four steps, defined in `@theme`. Tailwind v4 then generates the matching `rounded-chip`, `rounded-control`, `rounded-card` and `rounded-overlay` classes:

| Token | Value | Use |
|---|---|---|
| `--radius-chip` | 6px | badges, tags, type pills, checkboxes, small icon wells |
| `--radius-control` | 10px | buttons, inputs, selects, tabs, list rows, sprite wells |
| `--radius-card` | 14px | panels, cards, party tiles |
| `--radius-overlay` | 20px | modals, drawers, sheets (top corners only on phone sheets) |

`rounded-full` is kept only for avatars, the toggle-switch thumb and the HP bar ends. **Nested rule:** an inner radius equals the outer radius minus the padding, with `--radius-control` as the minimum.

## 3. Spacing scale

The 4 px base Tailwind already provides, restricted to **4, 8, 12, 16, 24, 32, 48**.

| Context | Value |
|---|---|
| Panel padding | 20px desktop, 16px under `sm` (`p-4 sm:p-5`) |
| Card / tile padding | 16px (12px for dense rows) |
| Row padding | 10px × 12px, so rows land on 44 px |
| Gap inside a card | 8px |
| Gap between cards | 12px on phone, 16px on desktop |
| Gap between sections | 24px; between page header and content, 24px |

The 17 census paddings collapse to 3 card paddings (12 / 16 / 20) and 1 row padding.

## 4. Type

**Load the font.** Self-host Inter Variable through `@fontsource-variable/inter` (one import in `main.tsx`, about 100 KB woff2), or drop the name and use the system UI stack on purpose. Today neither happens. Set `--font-display` on `html` as well as `body`, so Tailwind's `ui-sans-serif` stack stops winning on buttons.

| Role | Size / line-height | Weight | Case | Token |
|---|---|---|---|---|
| Page title | 28/34 (24/30 under `sm`) | 700 | Sentence | `text-title` |
| Section title | 18/24 | 650 | Sentence | `text-section` |
| Card title | 16/22 | 650 | Sentence; Pokémon and trainer names as stored, first letter capitalised | `text-card` |
| Body | 14/20 | 400 | Sentence | `text-body` |
| Small / meta | 13/18 | 500 | Sentence | `text-meta` |
| Label | 11/16 | 600 | **UPPERCASE**, tracking 0.06em | `text-label` |

- No `clamp()` per heading. The page title gets one breakpoint step.
- Arbitrary `text-[9px|10px|11px]` sizes go: 9 px is not readable at the table.
- **Uppercase is reserved for the Label role.** That covers field labels, section eyebrows ("PARTY", "PC BOX 1") and stat abbreviations (HP, ATK). Buttons, tabs, badges and type pills use sentence or Title case.
- **Data is normalised once** in a `displayName()` helper: "Modest", "Charmeleon", "Miracle Seed".
- **Two letter-spacings only:** `normal` and the label's 0.06em.

**The one mono rule:** mono is for strings someone **copies or types back**: room IDs, campaign IDs, formula and rule code. Everything numeric that players read at a glance (Lv, HP, stats, PP, ₽, damage, round number) stays in the sans with `font-variant-numeric: tabular-nums` (`tabular-nums` in Tailwind). Numbers then still line up in columns without switching font. Of the 134 `font-mono` uses, roughly 110 become `tabular-nums`.

## 5. Controls

| Token | Value | Use |
|---|---|---|
| `--control-h` | 44px | default for buttons, inputs, selects, tabs and icon buttons; the touch target |
| `--control-h-sm` | 32px | dense desktop toolbars only. Under `pointer: coarse` it grows back to 44px (`pointer-coarse:min-h-11`) |

- The 8 button heights become 2. `size="lg"` and MUI's own sizes go.
- **Button variants:** `primary` (filled `--color-primary`), `secondary` (`--bg-raised` fill with a border), `ghost` (text only), `danger` (`--color-danger` outline that fills on hover).
  - `action`, `outline`, `success` and `selected` merge into those.
  - No shadow on buttons and no `hover:-translate-y`.
  - Disabled is 40 % opacity **and** `cursor: not-allowed`, plus a no-fill style, so it can't be mistaken for `secondary`.
- **Every select and input has a visible label** (the `Field` component). In dense bars, the label sits as a small "Time" / "Weather" eyebrow above the control, or inside the control as a prefix ("Weather · Clear").
- **One `Tabs` component with two variants:**
  - `underline`: page-level sections (Trainer Manager roster / PC / bag, Compendium, Homebrew, Pokémon editor);
  - `segmented`: a filter choice inside a panel (All / Official / Homebrew, Campaign / Official, Move / Ability / Type forge).

  The player bottom nav stays its own pattern, since it is app navigation.

## 6. Badges and pills

Three styles, all `--radius-chip`, with no border and no shadow:

| Component | Height | Text | Fill |
|---|---|---|---|
| `TypeBadge` | 20px (sm: 18) | 11px / 600, Title case ("Grass") | `--color-type-*` with `--color-on-type` text |
| `StatusBadge` | 20px | 11px / 700, 3-letter code ("BRN") | `--color-status-*` with `--color-on-type` text |
| `Tag` (neutral meta: "Trainer", "Owner · Brock", "Modest", "Lv 5") | 22px | 12px / 500, sentence case | `--bg-raised`, text `--text-subtle` |

Fix the contrast with the same trick `--color-on-primary` already uses:

```css
.type-badge { --on: oklch(from var(--type-c) clamp(0.18, (0.62 - l) * 999, 1) 0 0); background: var(--type-c); color: var(--on); }
```

Grass, Electric, Ice, Ground, Bug, Fairy and Steel get near-black text. The other types keep white.

Counts and fractions ("2/6", "₽ 0") are not pills. They are plain `tabular-nums` meta text.

## 7. Sprites

All sprites come from PokeAPI's GitHub mirror. Measured: Bulbasaur fills 35×33 of `front_default`'s 96×96 canvas and Venusaur fills 79×69. Scaling the canvas therefore makes small species look like icons and leaves cards mostly empty.

| Slot | Rendered | Source | Notes |
|---|---|---|---|
| `icon` (list rows, turn-order chips, PC box cells under 48px, bag) | 40×30 at 1× or 2× | `sprites/pokemon/versions/generation-vii/icons/<id>.png` | Made for this size; tight crop |
| `tile` (party tiles, battle cards, PC box at 64px or more) | box 96–128px | `front_default` (classic pixel art), **auto-trimmed** to its opaque bounding box, then scaled by a whole number (2×, 3×) with `image-rendering: pixelated` to fit the box | Trimming removes the dead space that made sprites look tiny (Bulbasaur fills 35×33 of 96×96). Whole-number scaling keeps pixels crisp. Relative size between species is kept as far as the box allows |
| `hero` (summary panel, editor, compendium detail) | 160–240px | `front_default`, auto-trimmed, at a whole-number scale | Same pixel style as the tiles |
| `item` | 24 or 32px | `sprites/items/<id>.png` (30×30) | Poké Ball and held-item overlays use the `ItemSprite` atom, not raw `<img>` |

**Kendon's rule: classic pixel sprites only.** Never use the modern 3D-model sprites: Showdown `ani/` or `other/showdown/` GIFs, Pokémon HOME renders, or `other/official-artwork`. The Gen VII menu icons are allowed only at `icon` size. Trimming happens once per URL: draw to an offscreen canvas, find the opaque bounding box, cache it, and render with `object-position`/`object-view-box` or a CSS crop. Fallback: the untrimmed sprite.

The `Sprite` atom takes `slot="icon|tile|hero"`, picks the source and handles fallbacks (the existing `onError` chain plus the Poké Ball). Its callers never set a size class. `pixelated` stays for `icon`, `tile` and pixel `hero`; artwork uses smooth scaling.

**Built (Oct 2026):** `atoms/PokemonSprite.tsx` (`Sprite`, slots icon 40×30 / tile up to 128px / hero up to 192px; the box shrinks with its container and the scale follows). `tile` caps the scale at 2× so a 35px Bulbasaur doesn't dwarf an 80px Venusaur next to it; `hero` scales as far as it fits. Trim boxes are cached per URL in `utils/spriteTrim.ts`; a canvas that can't be read falls back to the untrimmed sprite. Party tiles are `molecules/PokemonTile.tsx`, move rows `molecules/MoveRow.tsx`, status pills `atoms/StatusTag.tsx`.

## 8. Page and section headers

**PageHeader**, one per route:
- an optional back `IconButton` on the left, for nested pages only. This replaces the "← BACK TO LOBBY" text link and the circle back button;
- the title (`text-title`) and a one-line description (`text-body`, `--text-subtle`, regular weight, not 21 px bold);
- actions on the right: at most one `primary` and one `secondary`;
- no icon, emoji or gradient. On phone, the actions wrap under the title, full width.

**SectionHeader** sits inside a panel:
- a `text-section` title with an optional count in meta text ("Party · 2 of 6");
- actions on the right, in ghost or secondary style;
- a 12px gap below. No divider unless the section scrolls.

**PanelHeader** is for the three Trainer Manager columns and modal headers: the same as SectionHeader, with a 1px `--border-subtle` divider under it. Every column has one, so all the column tops look alike.

## 9. Empty states

| Component | Use | Look |
|---|---|---|
| **EmptySlot** | a fixed number of slots: party (6), PC box cells | Same size as a filled `PokemonTile`. 1px dashed `--border-subtle`, `--radius-card`, centred "+ Add Pokémon" in meta text. At most **one** large empty slot shows on phone; the rest collapse into a "4 empty slots" row |
| **EmptyState** | a list or panel with nothing in it | A 24px lucide icon in `--text-subtle`, one sentence in `text-body`, and an optional `secondary` button. Left-aligned inside a list and centred inside a full panel. No h2, no italics, no mono |
| **Placeholder detail panel** (the Summary column) | – | Shows the **selected** trainer's summary (party HP and status at a glance) instead of "Hover an entity", which never fills on touch |

## 10. Components that own each pattern

| Pattern | Component | Exists? | Change |
|---|---|---|---|
| Panel / card / well | `Card` | yes (`atoms/Card.tsx`) | Variants become `panel` · `well` · `dashed` · `overlay`. Remove `glass`, `accent`, `elevation`, `interactive` and the translate-on-hover. Padding becomes `none` · `sm` (12) · `md` (16) · `lg` (20) |
| Column with header | `Panel` | no | `Card` plus `PanelHeader` |
| Page header | `PageHeader` | no | §8 |
| Section header | `SectionHeader` | no | §8 |
| Pokémon in a party / box | `PokemonTile` | no (inline in `TrainerPartyRoster`, `PokemonCombatCard`, `PCBoxGrid`) | One fixed-height tile: sprite well, name, Lv tag, types, HP meter, item. Actions sit in a kebab menu or an always-visible row, never hover-only |
| Label + value rows | `StatRow` | no (Summary panel, editor) | label left in meta, value right in `tabular-nums` |
| HP / stat bar | `ProgressBar` / `Meter` | yes | Drop MUI LinearProgress styling differences; 6px height, `rounded-full` |
| Type pill | `TypeBadge` | yes | The **only** type pill; delete `Badge variant="type"` and the inline versions on the Compendium Types tab and editor moves |
| Meta tag | `Tag` (rename `Badge`) | yes | §6 |
| Status | `StatusBadge` | no (Badge with a colour) | §6 |
| Empty | `EmptySlot`, `EmptyState` | no | §9 |
| Tabs | `Tabs` | no (six inline versions) | §5 |
| Labelled control | `Field` | no | label + `Input` / `Select` / `NumberInput` |
| Icon button | `IconButton` | no (MUI IconButton inline) | 44px square, `--radius-control`, ghost |
| Sprite | `Sprite`, `ItemSprite` | yes | add `slot` (§7) |
| Modal | `Modal` | yes | `Card variant="overlay"`; no glass or blur; bottom sheet under `sm` |

## 11. Lint check: block ad-hoc geometry outside atoms

The check is a ratchet. It fails when a file gains new ad-hoc shadow, radius, accent-border, gradient, arbitrary-text-size or tracking classes, so it can land today with the existing hits (861 in 81 files, measured on this commit) and drive them down.

It lives in `scripts/check-design-tokens.mjs` and runs as part of `npm run lint` (`npm run check:design-tokens` on its own).

```jsonc
// package.json
"lint": "eslint . && npm run validate-standards && node scripts/check-design-tokens.mjs"
```

- **Scope:** `src/**/*.tsx`, excluding `src/components/atoms/`, `__tests__`, `__stories__` and `*.stories.tsx`.
- **Pattern:** `shadow-(sm|md|lg|xl|2xl|inner|\[)`, `rounded-(sm|md|lg|xl|2xl|3xl|\[)`, `border-[tblr]-[2-8]`, `bg-gradient-to-`, `text-\[\d+px\]`, `tracking-(wide|wider|widest)` and `backdrop-blur`.
- **Baseline:** `scripts/design-tokens-baseline.json` holds per-file counts. Running with `--update` rewrites it after a cleanup. A file that goes over its count fails with the offending lines. A new file is allowed 0.
- The new tokens (`rounded-card`, `rounded-control`, `rounded-chip`, `rounded-overlay`, `shadow-pop`, `shadow-overlay`) are not matched, so migrating to them always lowers the count.

## 12. Migration order (smallest diff, largest visible effect)

1. Load the font and set it on `html`. Add the tokens to `index.css` (§1–5); this is additive and changes nothing visible yet.
2. `Card`: remove the shadow from `panel` and `surface`, remove the inset, remove `glass`, set the radius to `--radius-card`. Delete the 4 px bars in `TrainerListSidebar` and `TrainerProfileHeader`, the gradient bars on Home and the `border-l-4` rails. The shadow and decoration issues on every page change in one commit.
3. Make `TypeBadge` the only type pill, with on-type contrast. Add `Tag` and `StatusBadge`.
4. `Sprite slot=…` and `PokemonTile`, used by the Trainer Manager roster, the battle cards and the PC box.
5. `PageHeader`, `SectionHeader`, `PanelHeader`, `Tabs`, `Field`, `EmptySlot` and `EmptyState`, page by page. Turn on the lint ratchet after step 2.
