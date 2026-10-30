# Design panel brief: the trainer system

You are one of four designers on a panel; the others are other AI models. Each of you writes an independent proposal
first. Afterwards you will read and critique each other's proposals.

## The app

The app is a Pokémon tabletop RPG manager. It is in the current directory; READ ONLY, do not edit any file.
- A DM runs campaigns, and players are trainers who own Pokémon.
- Battles aim for 1:1 parity with the main games, using Pokémon Showdown as the reference.
- The app never rolls dice. Chance events become "roll for X (N%)" prompts that the table answers.
- Battles are free-roaming: any number of Pokémon per side, and any Pokémon can target any Pokémon. Range is decided by
  the DM on a physical map.
- Homebrew content (moves, abilities, items, types, statuses, field effects) all runs through ONE data-driven rule
  engine. A rule is a trigger + conditions + actions; the engine has 29 events, 59 conditions and 228 actions. Read
  `src/engine/rules/RuleDictionary.ts` to see exactly what exists. Trainer skills already reach their Pokémon in battle
  through this engine.
- There is NO trainer level. The party shares one level, raised by DM milestones. Caught Pokémon sync up to it. The level
  range is 1–100.

## The design owner's goals (Kendon), binding

- Take D&D races, traits and classes (from the free SRD 5.2.1, CC-BY-4.0) and convert them into Pokémon terms.
- Trainers keep D&D ability scores (Str, Dex, Con, Int, Wis, Cha) for roleplay; this is already built.
- One class per trainer, with no multiclassing for now.
- Class effects must be **BUILD-DEFINING**: "I want players to really think on it."
- Origins are regions (Kanto, Johto, …), with areas within regions for more specific origins. DMs can add their own.
- Ability scores may optionally affect non-battle things such as catching, friendship and obedience. This is a campaign
  toggle and probably not battle.
- Party synergies (3+ of one type, a full Eeveelution team, Plusle + Minun, …) affect ONLY the Pokémon involved.
- Class features unlock as the party level rises; it's a skill tree tied to Pokémon level.
- It must stay fun at a table: no spreadsheet bookkeeping, and timers and choices players can plan around.

## Read first

- `DOCS/trainers/CONVERSION_DRAFT.md`: the current draft, with Kendon's answers at the end.
- `DOCS/homebrew/TARGET.md`: the Decisions sections, especially 10–24.
- `src/engine/rules/RuleDictionary.ts`: what the rule engine can express today.
- `DOCS/SHOWDOWN_REFERENCE.md`, the "Deliberate differences" section, for how the app departs from the games.

## Your task (round 1)

Write a complete proposal for the trainer system, in markdown, under 2,500 words:

1. **Overall structure:** how class, origin, background, specialties, synergies and the level-based tree fit together,
   and at which party levels things unlock.
2. **All 12 classes:** for each, a name, a fantasy, a CORE build-defining mechanic, and 3–4 tier features. Each must be
   expressible with the rule engine or a small, named extension of it. Say which: point to the event/condition/action
   ids you'd use, or name the new one needed.
3. **Origins:** the region and area structure, with 2–3 fully written example regions including areas.
4. **Backgrounds and origin feats:** conversions.
5. **Party synergies:** a list, the exact effects, and how they're counted.
6. **Balance:** what keeps classes from breaking 1:1-parity battles; what's too strong; how a DM tunes it.
7. **Engine extensions:** the smallest set of new events, conditions or actions needed, as a list.
8. **Your top 3 risks and open questions for Kendon.**

Be concrete and opinionated. Prefer fewer, sharper mechanics over many small bonuses. Do not copy text from non-SRD D&D
books or from Pokémon Tabletop United; ideas only.
