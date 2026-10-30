# Encounters: design (SIGNED OFF by Kendon, 2026-10-28)

The decisions it rests on are TARGET.md Decisions 20–24 and DATA_SOURCES.md "Exception: encounter locations and habitats
come from Bulbapedia".

Principle: the app never rolls. It builds the table, shows each entry's chance, and the table rolls. The DM can always
skip the table and pick anything by hand.

## 1. The campaign roster (a better screen for the bans)

- **One screen, grouped by evolution line.** A row is a line (Pichu → Pikachu → Raichu, with Alolan Raichu inside), with
  **Team** and **Wild** toggles. A line can be expanded to toggle single species or forms.
- **Bulk actions:** all on / all off, by generation, by regional Pokédex, by type, legendaries and mythicals, Megas and
  other battle forms.
- **What a toggle means:** it hides the Pokémon from a list, not from existence.
  - Team off: not offered when adding to a trainer.
  - Wild off: not offered in encounter pools or wild pickers.
- **"Show hidden":** every DM picker has this switch, which shows banned entries (marked as hidden). Players never see it.
- **Storage:** the same data as today's bans (`blacklist.pokemon.<id>`); no second list. It replaces today's per-entry
  toggles in the Compendium drawer as the main way to set bans, and the drawer toggles stay.
- **When:** offered as a step after creating a campaign (skippable), and always available from Campaign Settings.

## 2. Habitats and source data

**Habitat list:** based on Scarlet/Violet's biomes, plus the encounter methods older games use:
- **Land:** Grassland, Forest, Mountain, Cave, Desert, Polar / Snow, Swamp, Bamboo, Beach, Town / Urban, Ruins.
- **Water:** Lake / River, Ocean, Underwater.
- **Special:** Sky (flying-only spots), Volcano, Space / Distortion.
- The final list gets settled while the import runs, by mapping what Bulbapedia actually uses.

**Per-species habitats** come from a build-time import of Bulbapedia, covering every generation:
1. For each species, read the locations it appears in, in every game, with the method (grass, surfing, fishing, Rock
   Smash, Headbutt, overworld biome) and, where listed, the time of day or weather.
2. Map each location and method to habitats. Scarlet/Violet biomes map directly; older games map by method and location
   name (surfing → Lake or Ocean, "cave" or "tunnel" → Cave, and so on).
3. A species gets the habitats it appears in most.
4. Gift-only and legendary Pokémon get habitats from their story location (e.g. Mewtwo → Cave), marked as such.
5. Homebrew species are DM-set, and get a guess from type until edited.

The import writes `src/engine/data/habitats.json` (CC BY-NC-SA 2.5, credited to Bulbapedia) with the source per species,
plus a report of rows it couldn't parse, which are hand-fixed. The DM can edit any species' habitats per campaign; these
are today's `biomeOverrides`, generalised.

**Rarity default** per species: derived from catch rate (and legendary status), shown as common / uncommon / rare / very
rare / legendary. The DM can override it per campaign (today's `spawnRarities`).

## 3. Regions, locations and sections

```
Region            (e.g. "Kanto", or a custom "Isles of Vael")
 └─ Location       (route, town, cave, lake, forest…)
     └─ Section    (north tall grass, the pond, the cave's B2F…)
         ├─ habitats        (the editor's habitat filter, remembered; it never fills the pool)
         ├─ method          (walk / surf / fish / headbutt / overworld…, optional)
         ├─ levels          (relative to the party: −5..−2; or fixed: 3–6; per section, default follows the levelling mode)
         └─ entries[]       species, weight or rarity (override), optional level range,
                            optional conditions: time of day / weather / season
```

**Building a section** (Kendon, 2026-10-29: habitats are a search filter that helps the DM build their own pool, not
a list to pick down from). The editor has two parts:
1. **Find Pokémon**, the candidate list. Filters: habitats (one or more), generation, regional Pokédex, type, rarity and a
   name search, plus "Show hidden" for Wild-banned species (DM only). Each set filter must match; habitats use the
   campaign's `biomeOverrides` first, then Bulbapedia's; generation and regional Pokédex come from the roster's data
   (`speciesLines.json` via `utils/roster.ts`). Each candidate shows its sprite, name, habitats and rarity, with an
   **Add** button. **Add all shown** adds every candidate, and asks first when that's more than 20. A name search also
   lists matches outside the other filters, so one can be added without clearing them. Megas and other battle-only forms
   are never candidates.
2. **This section's Pokémon**, the pool: only what the DM added. Each entry has rarity, custom weight and level-range
   overrides, a Remove button, and its resulting %. Over 100 entries, a short note says a d100 table can't give every
   entry its own row and suggests trimming.

Nothing is in the pool until the DM adds it; changing a filter only changes the candidates. The section stores its
entries; of the filters, only the habitats are saved, so reopening the editor shows the same candidates.

**Weights:** each rarity tier maps to a weight (common 40, uncommon 20, rare 8, very rare 3, legendary 1; DM-editable per
campaign). A per-entry weight overrides it. The table shows the % for each entry.

**Conditions** are optional per entry. When the DM sets "it's night, raining", entries that don't fit are hidden and the
percentages recompute.

## 4. Running an encounter

- **"Encounter" on a section:** the app shows the % table (current conditions applied). The DM rolls the table's d100 (or
  any die) and clicks the result, or picks freely.
- **Then:**
  - **Level:** the app suggests one from the section's rule; in party-level mode, the party level plus the offset.
  - **Shiny:** an unticked box, since shininess is the DM's call.
  - **Battle:** it goes straight into Battle Setup as a wild opponent.
- **Discovery:** a Pokémon seen this way counts as discovered for the compendium.

## 5. Real regions and templates

- **Import a real region:** build a region from Bulbapedia's per-location tables for a chosen game (e.g. Kanto from
  FireRed). Each location's encounter tables become sections, with the real rates as weights. The DM then edits freely.
  Phase 5, after custom regions work.
- **Templates:** "Save region as template" stores it under the DM's account (`users/{uid}/region_templates`).
  "Start from template" copies it into a campaign. Species bans aren't part of a template; the campaign's roster still
  applies. This needs new firestore.rules, owner-only. Phase 6.

## 6. Phases (each usable on its own)

**Phase 3 progress** (update with each commit):
- [x] 1. Data model: `regions/{id}` + `regions/{id}/locations/{id}` (sections inline), rarity weights in Campaign Settings, default rarity (catch rate + legendary, `spawnRarities` wins), rules DM-only (377afe6)
- [x] 2. Encounters page `/dm/encounters?campaignId=` with create / rename / reorder / delete at every level, DM nav tab (cc4f5c7)
- [x] 3. Section editor (habitats → species list, untick, outside search, overrides, Refresh from habitats) (ac9a13f)
- [x] 3b. Section editor reworked: filters (habitats, generation, regional Pokédex, type, rarity, name) find candidates, the pool holds only what the DM adds (Add / Add all shown), no auto-fill (642e790); live-checked on the rules emulator (Grassland + Gen 1, 6 added, Starly by search, table rolled), screens `section-editor-{1280,pool-1280,390}.png`
- [x] 4. Running an encounter (% table, d100 ranges, pick / Pick another, level + Shiny, Start battle, discovery) (1f94a83)
- [x] 5. Bulbapedia credit (Settings > Credits, Encounters footer) (a0d9eb8)
- [x] 6. Live check against the rules emulator, phone/desktop fixes, phase 3 marked done

1. The roster screen, plus "Show hidden" in DM pickers. **DONE** (Oct 29, 2026): `/dm/roster?campaignId=` (`pages/CampaignRoster.tsx`,
   lines from `utils/roster.ts` over `engine/data/speciesLines.json`, built by `scripts/build-species-lines.mjs`), from
   Campaign Settings and after creating a campaign. Bulk = a scope (all / generation / regional dex / type) narrowed to
   legendaries+mythicals or Megas+battle forms; a form takes its species' generation and dexes. "Show hidden" is in
   `AddPokemonModal`, the only DM species picker (Trainer Manager add, Battle Setup wild/boss); banned rows are left out
   rather than listed disabled. The homebrew Pokédex editor's clone/pre-evolution pickers ignore bans on purpose (they
   reference a species, they don't put one in play). Players have no add picker; their Compendium Compare list and the
   evolution wizard already leave banned species out. Note: a Team ban alone doesn't hide a species from the wild/boss
   picker; only a Wild ban does.
2. The habitat import script and `habitats.json`, with the hand-fix report. **DONE (2026-10-29).**
   `scripts/build-habitats.mjs` → `src/engine/data/habitats.json` (111 KB; accessor `engine/habitats.ts habitatsOf`),
   report `habitat-import-report.md`. 1117 entries (1025 species + 92 regional/other forms Bulbapedia lists apart):
   1063 mapped cleanly, 42 took their pre-evolution's habitats (no rows of their own), 9 have habitats plus a few
   unmapped rows, 3 have no habitat and are in the report (zarude, walking-wake, iron-leaves). Status: wild 970,
   gift/story-only 102, unobtainable-in-wild 45. 11 unmapped place rows in total. Scarlet/Violet habitats come from 60
   location pages' biome tables; Legends: Z-A (one city) counts only for species with no other rows. The UI credit line
   is a phase 3 to-do (DATA_SOURCES.md). A cold-cache run made 51 Bulbapedia API requests (25 titles each, ≥1.1 s
   apart) and took about a minute; re-runs read the cache.
3. Regions → locations → sections, the filtered species list, weights, the % table, and "Encounter" into Battle Setup.
   **DONE (2026-10-29).** `/dm/encounters?campaignId=` (`pages/Encounters.tsx`, DM nav tab "Encounters"). Storage:
   `campaigns/{id}/regions/{rid}` {name, order} and `regions/{rid}/locations/{lid}` {name, order, sections[]}, sections
   inline (`firebase/encounters.ts`); firestore.rules: DM only, reads included (the generic campaign-subcollection read
   rule skips `regions`). Model and maths in `utils/encounters.ts`: rarity weights (Campaign Settings > Encounter rarity
   weights, `encounter_rarity_weights`), default rarity from PokéAPI `capture_rate` (now in `speciesLines.json`, 6th field)
   + legendary/mythical, `spawnRarities` overrides (old 'Epic' = very rare); habitats = `biomeOverrides` (old names
   Water/Urban/Snow mapped), else `habitatsOf`, homebrew = own, base's, or a type guess; Megas and other battle-only forms
   are never in a pool. Section editor (`organisms/encounters/SectionEditor`, §3 "Building a section"): 'Find Pokémon' filters
   (habitats, generation, regional Pokédex, type, rarity, name, Show hidden; `utils/encounters.ts findCandidates`) and
   Add / Add all shown (confirm above 20); 'This section's Pokémon' holds only what was added, with rarity / custom
   weight / own level range per entry, Remove and the %. Encounter (`organisms/encounters/EncounterRunner`): d100 table, most likely
   first, whole percentages that sum to 100 (largest remainder; every entry gets a face while there are faces), type the
   roll or click the row, Pick another; level chips from the section (relative = party level + offsets), Shiny off;
   Start battle writes `trainers.<id>.discovered.<species>` for linked players and opens Battle Setup with router state
   `wildOpponent`, built by `utils/wildPokemon.ts createWildPokemon` (the Add wild opponent choices, shared with
   AddPokemonModal), party trainers preselected. Credit: `molecules/BulbapediaCredit` (Settings > Credits, page footer,
   editor, table). Screens: `DOCS/design/screens/rollout/encounters/`.
4. Optional conditions. **DONE (2026-10-29, 745e9be).** Per entry `conditions {time[], weather[], season[]}` (empty =
   any), set in the section editor's per-entry panel (time morning/day/evening/night; weather = `hooks/useWeatherOptions`,
   the app's list plus homebrew weathers, shared with Trainer Manager; season spring..winter). The encounter table has a
   'Current conditions' bar (time, weather, season); entries that don't fit are hidden ("N Pokémon hidden") and the % and
   d100 ranges recompute over the rest (`utils/encounters.ts entryFits`). Remembered on the campaign as
   `encounter_conditions` (DM write, rules test). Live-checked on the rules emulator: Night → Pidgey/Hoothoot/Rattata
   40/40/20, Day+Sun → Pidgey/Ledyba/Rattata 50/25/25; screens `conditions-{editor,table}-1400.png`.
5. Importing a real region. **DONE (2026-10-29, 4cd7dde).** `scripts/build-region-imports.mjs` (GAMES table: add a game
   by its categories, catch template, game column and time columns) reads Bulbapedia's location pages (cached in
   `$TMPDIR/bulba-cache`, shared with build-habitats, ≥1.1 s apart, its User-Agent) and writes
   `src/engine/data/regions/<game>.json` (CC BY-NC-SA 2.5 `_meta`) + `index.json` (the app's game list) +
   `DOCS/encounters/region-import-report.md` (rows never guessed: gifts, trades, fossils, one '?' weight). Built:
   FireRed (Kanto + Sevii, 69 locations / 292 sections), Platinum (Sinnoh, 63 / 443), Scarlet (Paldea, 31 / 173 biome
   sections). Cold-cache cost: 30 API requests (+4 manual probe requests while writing it); the Paldea pages came from the
   habitat import's cache. Species = PokéAPI slugs by dex number; form labels pick PokéAPI form rows (Paldean Wooper,
   Tauros breeds, Basculin stripes, Toxtricity, Lycanroc, Oricorio...), cosmetic-only forms (flower colours, Shellos seas,
   female Pyroar) are the species itself, anything else is reported. Time-of-day columns → `conditions.time` + per-time
   `timeWeights` (Gen IV day = day + evening); duplicate rows in one table merge. App: Encounters > 'Import region'
   (`organisms/encounters/ImportRegionDialog`, `utils/regionImport.ts`, each file its own lazy chunk via
   `import.meta.glob`), one region doc + its locations in batches (`createRegionWithLocations`). Party-level campaigns get
   relative levels offset from each section's median. Live-checked: Platinum Route 201 Grass reads morning
   Starly/Bidoof/Kricketot 50/40/10, day 50/50, night 50/40/10 (Bidoof first), as in the game. Screens
   `import-region-dialog-1400.png`, `import-route201-day-1400.png`.
6. Templates. **DONE (2026-10-29, b47208e).** Region rows have 'Save as template' (bookmark icon): the region's locations
   and sections, one doc at `users/{uid}/region_templates/{id}` {name, created_at, locations[]} (`firebase/regionTemplates.ts`,
   refused over 900 KB). 'Start from template' (`organisms/encounters/RegionTemplatesDialog`) lists the DM's templates
   with Start / Delete and copies one into the campaign as a new region. firestore.rules: owner-only read/write (nested
   under `users/{userId}`; rules test: owner yes, another player / another DM no). Bans: a Wild-banned species copied in
   stays in the pool, tagged 'Hidden in this campaign', and the encounter table leaves it out ("N Pokémon hidden in this
   campaign"). Live-checked on the emulator: Johto saved, started in a second campaign with Hoothoot Wild-banned → pool
   tag shown, night table Pidgey 67 / Rattata 33. Screens `templates-dialog-1400.png`, `template-hidden-in-campaign-1400.png`.
7. A player area map: "Pokémon found here" for locations the party has visited, behind a campaign toggle (default off). A Pokémon caught or seen in a section counts as seen there. **DONE (2026-10-29,
   0eb2cad + 351e562).** Campaign Settings > 'Player area map' (`player_area_map`, default off). Storage: one
   player-readable doc per location, `campaigns/{id}/area_map/{locationId}` {region_id, region_name, location_name, order,
   visited, seen{}, caught{}} (`firebase/areaMap.ts`); the pools are never copied there. Written by the DM only: the pin
   button on a location row marks it visited (or not; the row then says 'Visited'); Start battle from a section marks
   the location visited and the species seen (`recordAreaSeen`) and hands the area to Battle Setup, which stores it on
   the session as `encounter_area`; 'Caught it' in that battle records the species caught there (`recordAreaCaught`).
   Players: a map button in their campaign header (only while the toggle is on) opens `/trainer/:roomId/areas`
   (`pages/AreaMap.tsx`): visited locations by region, each with 'Pokémon found here' (seen or caught, Caught tagged),
   Bulbapedia credit. firestore.rules: `area_map` is excluded from the generic subcollection read; a campaign player
   reads a doc only if the toggle is on AND the doc is visited (queries must filter `visited == true`); only the DM
   writes; `regions` stay DM-only (rules tests). Live-checked on the emulator with both accounts: toggle on, Route 201
   marked visited, Hoothoot battle started on Route 30 → the player's Areas list both (Hoothoot under Route 30), the
   player's reads of `regions`, an unfiltered `area_map` list and an `area_map` write are denied; toggle off → reads
   denied and the page says so. Screens `area-map-{setting,dm-visited,player,player-header}-1400.png`, `area-map-player-390.png`.
   Not live-checked: the catch path (needs a full wild battle; covered by `DMBattleCatch.test.tsx`).

## 7. Kendon's answers (2026-10-28)

1. Is the habitat list in §2 right? Add or remove any?
   looks ok
2. Are the rarity weights (40 / 20 / 8 / 3 / 1) a sensible default?
   makes sense
3. Should a section allow evolved forms only above a level? (In the games, evolved Pokémon show up on later routes; here the DM would just add them.) I'd skip it.
   yeah skip
4. Should players ever see the encounter tables, e.g. a "Pokémon found here" list for areas they've visited, like the in-game Pokédex area map? Default: no, DM only.
   have a toggle
5. Should catching anything from a section count it as "seen" in that location for a future player-side area map? Only if 4 is yes.
   sure
