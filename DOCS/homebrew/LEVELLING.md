# Levelling (TARGET.md Decisions 10 and 20)

## Progress (updated per commit; a later agent resumes from here)

- [x] 1. Campaign setting `levelling_mode` ('milestone' default | 'party_level' | 'xp'), `party_level`, `exp_share` (Home > Campaign Settings > Levelling; `utils/levelling.ts levellingOf`)
- [x] 2. One level-up dialog (stats, moves for every level passed, evolution offer): `organisms/modals/LevelUpDialog.tsx` (`LevelUpDialog`, `LevelUpHost` in Trainer Manager and the player's page); Rare Candy goes through it
- [x] 3. Milestone: DM 'Level up' action (Trainer Manager > Levels: trainers' parties or chosen Pokémon, +N; `organisms/LevelsPanel.tsx`, `utils/levelling.ts levelUpBatch`)
- [x] 4. Party level: Raise party level (Levels panel; party AND PC), catch sync on the DM battle page (`catchSyncWrite`, never down), new Pokémon default to the party level (`defaultNewLevel` in AddPokemonModal), wild-opponent level offset in Battle Setup step 3
- [ ] 5. Game XP: End-battle award summary, XP bar, bonus XP, EXP Candy
- [ ] 6. firestore.rules: players can't raise their own level or XP
- [ ] 7. OUTSIDE.md 2.x marked, TARGET.md Decision 10 updated
- [ ] Live check against the rules emulator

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
