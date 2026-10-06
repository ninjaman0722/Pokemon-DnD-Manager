# Showdown parity fix plan

**Source:** the PS audit files in this folder: abilities-a-l.md, abilities-m-z.md, items-status-field.md, moves.md. Together they hold 466 findings (88 high), plus 188 Gen 9 moves and 86 held items with no mechanics.

**Strategy:** fix shared ROOT CAUSES first, because each one clears dozens of findings. Then do per-entry highs, then mediums, then missing entries. Each wave is one agent working on main. Waves run in order, because they all touch the engine core.

Every fix follows DOCS/SHOWDOWN_REFERENCE.md:
- read the PS entry, then cite it in the commit and the test;
- write tests with hand-derived numbers;
- homebrew must get the same behaviour through data;
- PS randomness becomes `rollFor`.

When a wave fixes a finding, append `FIXED <commit>` under that finding in the audit file. The audit files are the living checklist.

## Wave 1: move data comes from Showdown (moves.md part 2 and 3; many ability findings depend on it)
Root cause: PokéAPI has no move flags, priority is dropped at load (pokeApi.ts ~78-91), self stat changes are applied to the target (meta.category is ignored), recoil is read as flat HP, there is no crit ratio or willCrit, no spread modifier, and the translator skips MoveMechanics rules instead of merging them.
- Add a small build script (scripts/) that reads ~/Projects/reference/pokemon-showdown/data/moves.ts and writes src/engine/data/psMoves.json with ONLY the mechanics fields per move id: priority, flags, critRatio, willCrit, multihit, recoil, drain, struckByContact/contact, target, self/selfBoost, secondary/secondaries (chance, status, volatileStatus, boosts, self), ignoreImmunity, breaksProtect, and the like. Commit the JSON, so the app has no runtime dependency on the clone. Re-run the script when PS updates.
- Move loading: PS data is the source of truth for mechanics fields. PokéAPI stays for names, text and anything PS lacks. Custom homebrew moves keep their own fields.
- moveGroups.json groups become derived from PS flags where PS has a flag (contact, punch, bite, slicing, sound, powder, bullet, pulse, wind, dance, protect, mirror, ...). Remove the hand lists PS already covers.
- Fix the following, citing PS:
  - self vs target stat changes and secondaries;
  - recoil and drain as a fraction of damage dealt (PS rounding);
  - crit stages (PS critMult [0,24,8,2,1]) incl. critRatio, willCrit, Focus Energy and crit items;
  - the 0.75 spread modifier;
  - merging the translator's rules with MoveMechanics rules;
  - once-per-move vs per-hit for on-hit effects;
  - Protect: status moves and the protect flag (moves without it bypass); King's Shield, Obstruct, Silk Trap and Burning Bulwark only punish/block per PS.
- Ability findings that only needed flags or priority (Iron Fist, Strong Jaw, Sharpness, Mega Launcher, Reckless, Sheer Force, Prankster incl. the Dark immunity, Armor Tail, Dazzling, Queenly Majesty, Triage, Gale Wings, Rough Skin/Static contact) should mostly start working. Verify each, and mark it in the audit file.

## Wave 2: scoping, switch-in and field duration
- **Damage and stat modifier rules hit the wrong side** (Thick Fat, Filter, Fluffy, Blaze/Overgrow/Torrent/Swarm, Aerilate/Galvanize/Pixilate, Wonder Guard, Dry Skin; plus the known bystander Charcoal/resist-berry gap). Give damage-modifier events PS owner semantics: onBasePower/onModifyAtk/onModifySpA = the attacker's own; onSourceModifyDamage/onModifyDef/onSourceModifyAtk = the target's; onAllyX/onAnyX explicit. Fix this at the root, like the on-hit fix.
- **Switch-in abilities must fire** for the Pokémon that start the battle and for replacements after a faint (Intimidate, Download, weather setters, Frisk, Imposter...).
- **Field duration:**
  - weather, terrain and rooms get turn counters (5 turns, 8 with the extender items/rocks);
  - setters fire on switch-in, not every turn start;
  - weather wars follow PS;
  - extreme weathers persist while the holder is on the field.
- **Status aliases** in one place (burn/burned, freeze/frozen, poison/badly poisoned, attract/infatuated, disable/disabled).
- **Ally immunities protect only the holder** (CombatantProperties ~1518-1555), except true ally effects (Aroma Veil, Flower Veil, Sweet Veil, Pastel Veil per PS).
- Absorb abilities (Motor Drive, Sap Sipper, Storm Drain, Lightning Rod, Flash Fire's boost) must give their boost: passive stat-change rules never run.
- Mold Breaker family: implement the PS `breakable` flag on abilities (generate it from PS data/abilities.ts flags.breakable into the same JSON approach, or a list in data), and make Mold Breaker/Teravolt/Turboblaze ignore breakable abilities.

## Wave 3: statuses and volatiles (items-status-field.md)
- Flinch as a volatile that blocks this turn's move and is not a major status.
- Sleep as a 1–3 turn counter set on infliction (the DM rolls it).
- Confusion as a 2–5 turn counter (the DM rolls it).
- Toxic: bad poison with an escalating counter.
- Leech Seed, binding/trapping moves (Bind, Wrap, Fire Spin, Whirlpool, Infestation, ...) and Taunt as conditions.
- Stealth Rock damage by type effectiveness (1/32–1/2) and its move actually setting the hazard.
- Spikes/Toxic Spikes layers; Poison types absorb Toxic Spikes; Heavy-Duty Boots.
- Defog/hazard-move side fixes.
- Psychic Terrain priority block.
- End-of-turn order per PS residual order.

## Wave 4: per-entry HIGH findings still open after waves 1–3
Work through each audit file's remaining `high` entries, e.g.:
- Sturdy (full HP only, single hit)
- Intimidate blockers and Guard Dog
- Levitate Ground immunity for non-Flying
- Flash Fire boost
- Protosynthesis/Quark Drive
- Poison Heal
- Orichalcum Pulse/Hadron Engine stat boosts
- Life Orb 1.3x
- Pixilate 1.2x
- Magic Bounce, Skill Link, Supreme Overlord
- the broken moves (Silk Trap, Defog, Tera Blast, Final Gambit, Toxic/Poison Fang)
- Rawst/Aspear (via aliases)
- the Adamant/Lustrous Orb grouping bug

## Wave 5: MED findings, then about 65 "badge-only" abilities
Wire the badge-only abilities to existing engine properties where the engine supports them. Otherwise implement them per PS.

## Wave 6: missing entries
- 188 standard moves needing mechanics (moves.md part 4; the biggest groups are variable-power and other handlers);
- 86 held items;
- 4 Embody Aspect abilities (need Terastallization; ask Kendon first).

## Not in scope without Kendon
- Terastallization.
- Megas/Z-moves/Dynamax beyond what exists.
- The catch system (deliberate).
