# Levelling (TARGET.md Decisions 10 and 20)

## Progress (updated per commit; a later agent resumes from here)

- [x] 1. Campaign setting `levelling_mode` ('milestone' default | 'party_level' | 'xp'), `party_level`, `exp_share` (Home > Campaign Settings > Levelling; `utils/levelling.ts levellingOf`)
- [x] 2. One level-up dialog (stats, moves for every level passed, evolution offer): `organisms/modals/LevelUpDialog.tsx` (`LevelUpDialog`, `LevelUpHost` in Trainer Manager and the player's page); Rare Candy goes through it
- [x] 3. Milestone: DM 'Level up' action (Trainer Manager > Levels: trainers' parties or chosen Pokémon, +N; `organisms/LevelsPanel.tsx`, `utils/levelling.ts levelUpBatch`)
- [x] 4. Party level: Raise party level (Levels panel; party AND PC), catch sync on the DM battle page (`catchSyncWrite`, never down), new Pokémon default to the party level (`defaultNewLevel` in AddPokemonModal), wild-opponent level offset in Battle Setup step 3
- [x] 5. Game XP: End-battle award summary (`organisms/XpAwardDialog.tsx`), XP bar (`molecules/XpBar.tsx`), bonus XP (Levels panel), EXP Candy (`utils/experience.ts`, `utils/pokeApi/experience.ts`)
- [x] 6. firestore.rules: players can't raise their own level or XP (`ownerKeepsLevel`; rules test 'levelling: ...', 20/20); players' Rare/EXP Candy use is refused in-app (`isLevelItem`)
- [x] 7. OUTSIDE.md 2.x marked, TARGET.md Decision 10 updated
- [x] Live check against the rules emulator (2026-10-28, throwaway campaign, deleted after; screenshots in `DOCS/design/screens/rollout/levelling/`)
- [x] Leftovers: Edit Pokémon's Level number raises through `levelUpWrite` (moves wait for the dialog); lowering only recalculates (`levelUp.ts levelEditWrite`: max/current HP, experience into the level's range, a pending gain above it dropped, no move offers). A Shedinja made from the level-up dialog joins Nincada's owner's party (Trainer Manager `handleAddEvolvedPokemon`), not the selected trainer's. Not checked in the browser.

## Settings

Flat fields on the campaign doc, read through `levellingOf(campaign)` (defaults for anything unset):

| Field | Values | Default |
|---|---|---|
| `levelling_mode` | `milestone`, `party_level`, `xp` | `milestone` |
| `party_level` | 1-100 | 5 |
| `exp_share` | boolean (XP mode) | true |

## The level-up flow (one path for every level gain)

1. Whatever raises a level (milestone, party level, catch sync, XP, Rare Candy) calls `utils/levelUp.ts levelUpWrite(p, to, learnset)`.
   It runs `levelUpTo` (max HP, current HP by the max HP gained, friendship per level) and stores the level-up moves of
   every level passed in `pending_level_up: { from, to, moves }` instead of placing them. A second gain before the
   dialog merges (from stays, moves add up).
2. `LevelUpHost` (DM: Trainer Manager, every campaign Pokémon; player: `/trainer/manager`, their own Pokémon, party and
   PC) opens `LevelUpDialog` for each Pokémon with a pending gain: before/after stats, then a select per new move
   (Learn it / Forget X for it / Don't learn it; four moves at most), Done = `resolveLevelUp` (clears the pending gain).
   'Later' leaves it for the owner's screen.
3. If a level-up evolution is ready (`evolutionRules.ts levelUpEvolutionReady`: a PokéAPI `level-up` trigger path whose
   requirements are all met), it offers Evolve (the existing `EvolutionWizardModal`) or Not now.

## Game XP (levelling_mode 'xp')

**Sources (fetched 2026-10-28):**
- Growth rates: PokéAPI `/growth-rate/{slow|medium|fast|medium-slow|slow-then-very-fast|fast-then-very-slow}`
  `levels[]`, saved as `src/engine/data/growthRates.json` (total experience at levels 1-100; checks: medium-slow
  L100 1,059,860, fast 800,000, erratic 600,000, fluctuating 1,640,000). A species' group is PokéAPI
  `pokemon-species.growth_rate`, stored on the Pokémon as `growth_rate` with its first experience.
- Base experience yield: PokéAPI `pokemon.base_experience` (pikachu 112, bulbasaur 64, zekrom 306); editable per foe in
  the award summary (homebrew species have none).
- Gain: Bulbapedia "Experience" > Gain formula, **the Gen VII+ scaled formula**, chosen because Gen VII, VIII and IX
  (the current games) all use it:
  `ΔEXP = (b·L/5 · 1/s · ((2L+10)/(L+Lp+10))^2.5 + 1) · t · e · v · f · p`.
  - b = foe's base experience, L = foe's level, Lp = winner's level (before any of this battle's experience: from Gen
    VI on all experience is gained at once, "based on the user's level before gaining any of the experience").
  - s = 1 participant, 2 Exp. Share non-participant. **Exp. Share: Gen VI+ whole-party behaviour** ("if Exp. Share is
    turned on, any Pokémon that did not participate in battle will receive half"), a campaign setting (`exp_share`,
    default on, as in Gen VIII+ where it can't be turned off).
  - e = 1.5 with a held Lucky Egg; f = 4915/4096 at friendship 220+ (Gen VIII+).
  - **No trainer-battle bonus:** Bulbapedia lists it as "If the battle is a Trainer battle (Gen I-Gen VI)".
  - Not modelled: t (outsider/traded), v (past its evolution level without evolving), p (Exp. Point Power/Exp. Charm),
    catch experience (Gen VI+).
  - Rounding (same section): the base part is integer division; each multiplier rounds with .5 going down.
  - Fainted Pokémon get none.
- EXP Candy: Bulbapedia "Exp. Candy": XS 100, S 800, M 3,000, L 10,000, XL 30,000 Exp. Points.

**What the DM sees:** End battle (XP mode) opens 'Experience': each fainted foe (level, base exp, editable), each player
Pokémon that battled (tick 'Battled' to change participation) and, with Exp. Share, the rest of the players' parties,
with the formula XP and a bonus field; Give XP writes it. Trainer Manager > Levels > Bonus XP gives a chosen amount to
chosen trainers' parties or Pokémon. Pokémon reaching a new level get the level-up dialog. The XP bar shows in the
Pokémon summary (Trainer Manager panel, the edit/summary modal) once a Pokémon has experience.
Manual level-ups (milestone, party level, Rare Candy) lift a tracked Pokémon's experience to the new level's minimum.

## Rules (firestore.rules `ownerKeepsLevel`)

An owner's update of their own Pokémon must keep `level` and `experience`, and may only keep `pending_level_up` or
clear it (null). So players can't level themselves; every level gain is DM-written (milestone, party level, catch sync,
XP award, bonus XP, Rare Candy/EXP Candy used by the DM), and the player resolves it: picks the moves (moveset,
learned_moves) and may evolve (the wizard keeps the level). The player page refuses Rare Candy and Exp. Candy with
"ask your DM" (`experience.ts isLevelItem`), since the rules would deny the write. Not live until Kendon deploys.

## Live check (2026-10-28, rules emulator via the dev switch; DM dev@dev.dev, player playerdev@dev.dev)

- Milestone +2 (Levels > Trainers' parties > Ash): Bulbasaur and Pikachu 10 -> 12. DM's dialog: stats table, Razor
  Leaf with "Forget X for it" (four moves known); forgot Growl. Pikachu left with Later; the player's page showed its
  dialog and the player swapped Play Nice for Electro Ball (write allowed). The player's forged `level: 50` write was
  refused (permission-denied). Screens 01, 02.
- Campaign Settings > Levelling = Party level 20 (03). Raise party level to 25 (04): Bulbasaur, Pikachu and the PC
  Sandshrew (18) all reached 25, NPC Rattata untouched. Bulbasaur's Ivysaur offer declined (Not now); Sandshrew (passed
  22) got the evolution offer (05) and evolved to Sandslash through the Evolve wizard.
- Wild battle, level-5 Zubat caught by Ash: synced to 25 on the battle page, dialog with its 20 levels of moves (06),
  then the Golbat offer.
- XP mode, End battle after a fainted wild Rattata Lv 20 (b = 51): Pikachu (battled, Lv 25) 161 XP, Bulbasaur and
  Zubat (Exp. Share) 81 each, matching the hand math (07); a 3,000 bonus took Bulbasaur (medium-slow) from 11,735 to
  14,816 = level 26 with its dialog; XP bar "14,816 · 428 to Lv 27" (08).
- Not checked live: the Battle Setup level offset field and AddPokemonModal's party-level default (unit-tested only).
