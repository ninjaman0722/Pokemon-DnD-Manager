# Project: Compendium Prototype Refactor

## Architecture
- **Main Entry Point**: `src/pages/Compendium.tsx` Coordinates state and active views.
- **Data Synchronization**: Uses `useFirebaseSync` to fetch campaign data in real-time. Interfaces with Firestore database triggers (`updateCampaignBlacklist`, `updateCampaignSpawnRarity`, `updateCampaignBiomeOverride`, `updateCampaignItemEconomics`, `updateCampaignMoveRestraint`) to save DM rules.
- **UI Design System**: Uses custom design tokens and theme-aware styling. All typography uses `<Typography>` atoms, and inputs/selects use custom wrappers (`<Input>`, `<Select>`).
- **Layout Shell**: Implements a desktop side navigation and a responsive bottom navigation for mobile, mapping to all compendium views.

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | Exploration & Codebase Analysis | Analyze current files vs prototype. Map variables and sync patterns. | none | DONE |
| 2 | UI Visual Shell & Navigation | Overhaul `Compendium.tsx` shell, navigation tabs, and theme variables. | M1 | DONE |
| 3 | Pokémon Tab & Team Builder | Update Pokémon grid, compare deck, and local trainer party list. | M2 | DONE |
| 4 | Split-pane Views | Refactor Moves, Items, Abilities tabs with Left-Right SplitView & DM controls. | M2 | DONE |
| 5 | Details Drawer & Evolution Tree | Implement visual recursive evolution tree & DM configuration drawer. | M3, M4 | DONE |
| 6 | Weather & Status Conditions | Refactor Weather/Field and Conditions tabs to load database/homebrew entries. | M2 | DONE |
| 7 | Verification & Audit | Verify build, lint compliance, run unit tests, and perform forensic audit. | M5, M6 | PLANNED |

## Interface Contracts
### Main Compendium ↔ Tabs & Drawers
- **Campaign State**: Real-time campaign document passed as `campaign` prop or retrieved via synchronization hooks.
- **Blacklists & Overrides**: Standard objects representing blacklisted items/moves/pokemon and item economics passed to individual views.
- **Select Action**: Selection callback `handleSelectEntity(name, category)` triggers split view or detail drawer.
- **DM Status**: Boolean flag `isDM` determines editing privileges and moderation tools visibility.
