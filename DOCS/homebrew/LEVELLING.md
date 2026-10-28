# Levelling (TARGET.md Decisions 10 and 20)

## Progress (updated per commit; a later agent resumes from here)

- [x] 1. Campaign setting `levelling_mode` ('milestone' default | 'party_level' | 'xp'), `party_level`, `exp_share` (Home > Campaign Settings > Levelling; `utils/levelling.ts levellingOf`)
- [ ] 2. One level-up dialog (stats, moves for every level passed, evolution offer)
- [ ] 3. Milestone: DM 'Level up' action
- [ ] 4. Party level: Raise party level, catch sync, new Pokémon default, opponent offset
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
