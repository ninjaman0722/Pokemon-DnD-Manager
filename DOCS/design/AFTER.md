# After the rollout: style census (October 2026)

Re-run of the census in `AUDIT.md` after the design-system rollout. Same in-page script, same accounts, same campaign
(*QA Kanto Run*), nord theme in dim mode, 1280 px and 390 px. Raw dumps are in `raw-after/`, the numbers in
`census-after.json`.

**How the two columns compare.** Both columns are computed by the same aggregator over the **54 captures that exist in
both runs** (routes, tabs and modals; the removed hover-summary page, the signed-out login and the light/deep theme
captures are left out). Elements are de-duplicated by tag + first 8 classes, so a count is "distinct styles", not
"elements". The surface and button rows differ slightly from `census.json`'s headline (111 vs 81 surface signatures)
because that file used a stricter surface filter; the before/after comparison below uses one method throughout.

## Headline

| Category | Before | After | System target (SYSTEM.md) |
|---|---|---|---|
| Distinct shadows on surfaces | 11 | 5 → **2 real** (none, `--shadow-overlay`)¹ | 2 + focus ring |
| Surface radii | 10 | 9 → **4 tokens** + 0px + structural²| 4 |
| Surface paddings | 21 | 19³ | 3 card paddings + row padding |
| Surface backgrounds | 22 | 8 | page / panel / well / raised |
| Surface border widths | 9 | 6 | 1px |
| Backdrop blurs | 4 | 3 → 1 real (the modal scrim)⁴ | none on panels |
| Button heights | 12 | 8 → **44 / 36** for buttons⁵ | 44 (+32–36 dense desktop) |
| Button radii | 9 | 5 | control |
| Button font stacks | 3 | **1** | 1 |
| Button shadows | 5 | **1** (none) | none |
| Button text sizes / weights | 7 / 5 | 6 / 3 | – |
| Badge styles (signatures) | 20 | **6** | 3 (TypeBadge, StatusTag, Tag) |
| Badge heights | 9 | 4 (20 type/status, 22 Tag, 28 step chip, 18 stale)⁶ | 20 / 22 |
| Badge radii / letter-spacings / shadows | 5 / 7 / 6 | **1 / 2 / 1** | chip / 2 / none |
| Text sizes | 13 | **6** (11, 13, 14, 16, 18, 28) | 6 |
| Text letter-spacings | 17 | **2** (normal, 0.06em label) | 2 |
| Text line-heights | 26 | 8 | 6 |
| Text weights | 6 | 5 (400, 500, 600, 650, 700) | – |
| Font stacks in text | 3 (Inter not loaded) | **2** (Inter Variable; Fira Code only on room/campaign IDs, item IDs and the formula) | 1 sans + 1 mono for IDs |
| Decorations (bars, rails, gradients, pseudo bars) | 20 | **11, all informational**⁷ | 0 decorative |
| Rendered Pokémon sprite sizes | 11 (32–288 px, one 96px PNG stretched) | 8: icon 40, whole-number tiles/heroes 96 / 192 / 288 / 384, plus 67 / 69 / 185⁸ | 4 slots |

Notes
1. The 5 strings are: `none` (77 surfaces), the overlay shadow on modals, a transparent MUI Paper reset (renders as
   none), and two that came from captures taken before the last fixes in this sweep: `shadow-sm` on the Textarea atom
   (fixed: atom now flat) and the old `shadow-lg` sticky nav (fixed: flat panel bar). Player-page captures were taken
   before those two fixes.
2. Surfaces use 14px (card, 27), 10px (control, 24), 20px (overlay) and 0px (page sections, 25). The rest are a
   modal's top-only corners (14 14 0 0), the MUI Paper inside the Modal atom (4px, invisible), and input roots from
   MUI (8/12/16px) that sit inside an atom's own rounded-control frame.
3. Paddings are still the noisiest number. 0 / 12 / 16 / 20 (the card tokens) cover 61 of 83 surfaces; the long tail is
   row and header paddings (10×14, 8×16, 0×12…), which SYSTEM.md lets vary by row type.
4. `blur(4px)` is the MUI dialog scrim (`backdrop-blur-sm`). The other two values came from the old nav capture.
5. Button heights: 44 (16) and 46 (6, buttons that wrap an input's border), 36 = `size="sm"` dense desktop buttons
   that grow to 44 on touch. 32 (Compendium card's compare toggle), and 58 / 76 / 114 / 318 are clickable tiles (party
   slots, PC cells, the "Add Pokémon" tile), not buttons.
6. 28px is the Battle Setup step number chip. The 18px "Lv" chip is from the player captures, taken before the sweep
   swapped PokemonTile's Lv chip to the `Tag` atom.
7. All 11 are data: HP bars, stat bars, the HP slider rail/track, and a 1px divider in the header toolbar. No accent
   rails, top bars, gradient text or pattern overlays remain (before: top bars, `border-l-4` rails, gradient h1s,
   gradient campaign bars, a nav underline bar, dot patterns).
8. Sprites are trimmed and scaled by whole numbers inside their slot box (SYSTEM.md §7), so most rendered widths are
   multiples of 96. 67 / 69 are PC-box cells at 390 px where a big species' trimmed sprite is larger than the cell and
   the atom shrinks it below 1× (by design: "below 1 only when the sprite is bigger than the box"); 185 (1.93×) is the player battle
   card's foe sprites; a fractional scale above 1 shouldn't happen in the atom, so this is probably a transform on an
   ancestor. Not traced in this sweep: check it next. No Showdown, HOME or official-artwork sprites anywhere.

## Code-level counts

| Pattern (outside `components/atoms`, tests excluded) | Before (f493af4) | After |
|---|---|---|
| Design-token ratchet hits (`shadow-*`, `rounded-*`, `border-[tblr]-N`, gradients, `text-[Npx]`, `tracking-wide*`, `backdrop-blur`) | 861 in 81 files | **85 in 11 files** |

The 11 files left are surfaces no rollout page owned: `TurnResolutionModal` (33), `InterceptModal` (23), `Login` (12),
`ShareDetail` (7), the error/loading molecules (`SessionLoadError`, `MoveLoadError`, `ErrorBoundary`), `ConditionToggle`,
`HitAllocator`, `ShareButton` and `TrainerProfileHeader` (1–2 each).

## Fixed in the sweep
- Global nav (`CampaignNavigation`): flat panel bar with a border (was `/80` translucent + `backdrop-blur-md` +
  `shadow-lg`), nav links `rounded-control` without the inset shadow and the 2px underline bar, appearance and user
  buttons `rounded-control` (were `rounded-xl` / `rounded-full`), the appearance menu on `--shadow-pop` with label-role
  headings (were 10px tracked bold).
- `Typography variant="label"` now renders the label role (11/16, 600, 0.06em, uppercase) instead of 12px bold
  `tracking-widest`: one change for its ~90 callers.
- `NumberInput` and `Textarea` atoms: `rounded-control`, no shadow (were `rounded-lg`/`rounded-xl` and `shadow-sm`).
- Compendium Compare: section title + description instead of a 24px/800 "Compare Deck", standard Swap / Reset buttons,
  label-role slot labels (were 900 weight), card-title species names via `displayName`, tabular stat numbers with the
  success colour for the best value (was `text-leaf-500` 800).
- "Lv" chips on `PokemonTile` and `PokemonDetailPanel` are the `Tag` atom (were 18px and 20px one-offs).

## What's still uneven
- Paddings (note 3): a long tail of row/header paddings. Worth a `Row` molecule if Kendon notices it.
- `TurnResolutionModal` and `InterceptModal` (56 ratchet hits between them) were never part of a rollout page.
- `Login` (signed-out) wasn't re-censused: the headless session can't sign out without losing its login. (Done in the final
  pass below from a separate never-signed-in session; screenshots in `screens/rollout/login/`.)

## Final pass (2026-10-22)

Re-run on the same 54 captures with the same script and aggregator (dumps in `raw-final/`, numbers in
`census-final.json`), after the four leftover pages, the sprite-scale fix and a padding pass.

| Category | Before | After rollout | Final |
|---|---|---|---|
| Surface signatures | 111 | 83 | 82 |
| Surface paddings | 21 | 19 | **12** |
| Distinct shadows on surfaces | 11 | 5 | **3** (none, the overlay shadow, a transparent MUI reset) |
| Surface radii | 10 | 9 | 8 (4 tokens + 0px + the modal's top corners, MUI Paper 4px, an input root 8px) |
| Surface backgrounds | 22 | 8 | 7 |
| Backdrop blurs | 4 | 3 | **2** (none, the modal scrim) |
| Rendered Pokémon sprite sizes | 11 | 8 incl. 185 (1.93×) | 8, **all whole-number scales**: icon 40, 96 / 192 / 288 / 384, plus 57 / 59 / 67 (PC-box cells at 390, below 1× by design) |
| Design-token ratchet | 861 | 85 | **8** (in 5 files) |

**Paddings, final 12:** the card steps 0 / 12 / 16 / 20 cover 65 of 82 surfaces; the row step 10×12 (7) and 0×12 for
44px rows whose height comes from `min-h-11` (4). The rest are one each: the segmented-control track (4px), a page's
bottom spacing (0 0 48), the turn-order chip (0 12 0 4, the sprite sits flush left), the detail panel header (0 20 =
the panel step, horizontal only), the copyable-ID chip (pl-3, the copy button fills the right), and the player summary's
tab strip (0 16).

Fixed in the pass: atoms first (Input 14px → 12px sides; Textarea's double 8px → the row step; NumberInput lost its
`shadow-sm`; MoveRow 8 → 10px rows), then the bag pocket bar (8 → 12), Battle Setup's header (16×24 → 16/20 panel
step), the DM battle toolbar and the player page header (8×16 → the 10×12 row step), the DM battle body (12/24 → 16/20),
Add Pokémon result rows (4 4 4 12 → 0 12 on a 44px row), the Condition Clinic preview (24×0 → 16), the Item Forge
sprite well (8 → 12), the turn-order chip and the copy chip (10 → 12).

**Sprite scale (was note 8):** the 185px foe sprites were `TrainerBattlePanel`'s carousel putting
`transform: scale(1 - distance × 0.12)` on every card; that transform is gone (cards still fade). The `Sprite` atom
now warns in dev when its rendered scale isn't a whole number.

Ratchet hits left (8 in 5 files): `ErrorBoundary` (2), `SessionLoadError` (2), `ConditionToggle` (2), `MoveLoadError`
(1), `TrainerProfileHeader` (1).
