# Showdown parity audit: brief for every auditor

**Goal:** Kendon's biggest worry is AI hallucination on niche mechanics. Check every OFFICIAL entry in our engine data against Pokémon Showdown (PS), the reference, and list every mismatch. This is READ-ONLY. Do not edit the app repo or the PS clone.

## Paths
- App: /home/kendon/Projects/pokemon-dnd-app (main). Read DOCS/PROJECT_STANDARDS.md and DOCS/SHOWDOWN_REFERENCE.md (the "known PS gaps" section is already known, so don't re-report those).
- PS clone: ~/Projects/reference/pokemon-showdown.
  - Base `data/*.ts` = Gen 9.
  - Skip PS entries with isNonstandard 'CAP', 'LGPE', 'Custom', 'Future' or 'Unobtainable'. Include 'Past' (real, older games).
- Module map: ~/.hermes/skills/software-development/pokemon-dnd-vtt/SKILL.md.

## How our engine works (learn this before judging)
- Data entries are rule blocks: `{ event, conditions[], actions[], once? , owner? }`. The vocabulary is in src/engine/rules/RuleDictionary.ts and is interpreted by src/engine/rules/RuleEvaluator.ts.
- Passive behaviour comes from "dynamic property" actions, read by src/engine/CombatantProperties.ts (checkDynamicProperty, actionProvides).
- Some mechanics live in engine code, not data: damage in src/engine/DamageCalculator.ts; move execution in src/engine/turn/TurnMoveExecutor.ts; turn flow in src/engine/TurnResolver.ts and turn/TurnShared.ts; form changes in src/engine/formChange.ts; speed in src/engine/turnOrder.ts; field data in src/engine/data/fields.ts; move groups in src/engine/data/moveGroups.json.
- An entry that LOOKS incomplete in data may be handled in engine code. Grep the id and its property names before calling it missing.
- PS randomness (`this.random`, `randomChance`, `sample`) becomes a DM roll in our engine (`rollFor`). That is correct, not a mismatch. A chance VALUE that differs IS a mismatch.
- Catching uses a deliberate d20 system. Ignore it.

## What counts as a finding
For each entry, compare our behaviour with EVERY PS handler on the entry (onBasePower, onModifyAtk, onDamagingHit, onSourceDamagingHit, onResidual, onStart, onSwitchIn, onTryHit, onModifyPriority, onAnyX, condition sub-objects, flags such as breakable, `secondary`/`secondaries`, `self`, `ignoreImmunity`, recoil, drain, multihit, priority, target...). Report:
- **wrong-value:** a number differs (multiplier, %, chance, HP fraction, priority, stages, duration).
- **wrong-scope:** it triggers for the wrong Pokémon or side, or the wrong event, or the wrong timing.
- **missing-handler:** PS has a behaviour our entry lacks (e.g. our Intimidate lacks the Inner Focus/Oblivious/Own Tempo/Scrappy blocks; Mold Breaker interaction; Sheer Force interaction; Klutz/Magic Room suppression).
- **missing-entry:** PS has a standard entry (ability/item/move effect/condition) that we lack entirely. Check DOCS/*_backlog.json; if it's listed there, mark it "(backlog)".
- **extra-behaviour:** we do something PS doesn't.
- **unsure:** you can't tell from reading. Say what would settle it.

Do NOT report:
- Style.
- Our rule structure being different, when the behaviour is the same.
- Randomness turned into DM rolls.
- Anything already listed in SHOWDOWN_REFERENCE.md's known gaps.

## Evidence rules (override everything)
- Every finding cites BOTH sides: our `file:line` (or "absent") AND PS `file` + entry key + handler name, quoting the decisive PS line(s) (≤2 lines).
- No PS citation means no finding.
- You are reading, not running. Say "by inspection".
- If you are unsure, use the `unsure` tag. An empty result for an entry is fine; don't pad.

## Output (write incrementally, so a cutoff loses little)
- Append findings to your assigned file under DOCS/ps-audit/ as you go, one entry section at a time:

```
### <entry id>
- [tag] [high|med|low] <one-line what's wrong>
  - ours: <file:line or absent> — <what we do>
  - PS: <file> <key>.<handler> — "<quote>"
  - fix: <data change or engine change, one line>
```
- Severity:
  - high = changes battle outcomes commonly (damage, KOs, common abilities/items, wrong side).
  - med = niche but real.
  - low = cosmetic or extremely rare.
- At the very top of the file, keep a running `CHECKED: <n> entries, FINDINGS: <n>` line and update it each time you append.
- When finished, end the file with a `## Summary` listing high findings first, and the count of entries checked vs entries in your slice.
- Final reply: the file path, entries checked, findings by severity, and the top 10 highs.
