# Trainer identity: D&D → Pokémon conversion (DRAFT)

Status: **still a draft.** Section 1 (ability scores) is decided and built. Everything else was reshaped by Kendon's
answers of 2026-10-27 (recorded at the end) and is still open for markup. No code for classes, origins or backgrounds
yet.

Source: the D&D System Reference Document 5.2.1, which is free to adapt under CC-BY-4.0 (attribution at the end).
Anything that exists only in the paid books may be used as inspiration, but must not be copied word for word. The same
goes for fan systems such as Pokémon Tabletop United: ideas are fine, their text is not.

## How it fits the app (no new engine needed)

Every class, origin, background and feat is a homebrew entry in one editor shell, like Moves or Items. Each one has:
- a name and a description (tabletop text; enough to be usable);
- ability score changes (optional);
- **battle rules** (optional): the same trigger + conditions + actions rules that every ability and item uses. A
  trainer's rules reach their own Pokémon in battle (the engine already reads trainer skills).

SRD 5.2.1's layout is used:
- **Origin** (SRD "species") gives traits, but no ability bonuses.
- **Background** gives the ability bonuses, an origin feat and skills.
- **Class** gives the main features and progression.

A trainer has **one class** (no multiclassing for now).

## 1. Ability scores (BUILT, Oct 27 2026)

**Built:**
- `trainers.ability_scores {str, dex, con, int, wis, cha}`; a missing score counts as 10.
- Campaign settings, set in Home > Campaign Settings:
  - `ability_score_method`: 'standard_array', 'point_buy' or 'manual' (default manual);
  - `players_edit_ability_scores` (default true).
- Maths: `src/utils/abilityScores.ts`.
- The card is `organisms/AbilityScoresCard`, on the DM Trainer Manager (free edit) and the player's Trainer tab. Player
  edits follow the method: an array picker, a point-buy counter with points left, or number inputs.
- `firestore.rules` lets a player write `ability_scores` only while the campaign allows it, and only scores that fit the
  method. These rules aren't deployed yet.
- Screens: `DOCS/design/screens/rollout/ability-scores/`.

What it does:
- Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma on the trainer sheet.
- Modifier = floor((score − 10) / 2), shown as +2 / −1. The app never rolls; it shows the modifier for the table.

**Next (Kendon: "a toggle, maybe not battle, maybe other things"):** a per-campaign toggle, *Ability scores affect
Pokémon handling*, default off. When on, it applies only outside the damage maths:
- **Catching:** the thrower's Dexterity modifier is added to the catch d20, or Wisdom, the DM's choice per campaign.
- **Friendship:** Charisma modifier on friendship gains (e.g. +1 per gain at +2 or better). Exact numbers to decide.
- **Obedience:** a Charisma or Wisdom check when a much stronger Pokémon refuses an order (tabletop prompt, DM-run).
- **Field skills:** spotting hidden Pokémon (Wisdom), climbing, surfing and strength-style field moves (Strength / Con).
  These are table rolls the app just labels.

Battle damage stays untouched unless a class says otherwise.

## 2. Levels: party level, no trainer level

Kendon's direction: **there is no trainer level.** The party has one shared level, and milestones raise it. Every player
Pokémon and every player sits at the party level. Opponents are at, a little below, or a little above it, as the DM
chooses.

How it relates to TARGET.md Decision 10 (game XP or milestone, per campaign): party level is a third levelling mode,
**Party level (milestone)**. In it, the DM raises the party level, and every party Pokémon runs the shared level-up step
(`utils/levelUp.ts`) to match.

Open questions (Kendon is still thinking):
1. **DECIDED 2026-10-28: level sync.** A caught Pokémon jumps to the party level (TARGET.md Decision 20). The options considered for a low-level wild catch in a level-40 party were: Options:
   a. **Level sync:** a caught Pokémon jumps to the party level on capture (simplest; everyone stays equal).
   b. **Keeps its level:** it catches up at the next milestone, or with Rare Candies.
   c. **Scaled wilds:** wild encounters spawn around the party level (−5 to +2, DM-set), so the gap rarely matters.
   b and c combine well: wilds scale, and a deliberate low-level catch stays low until the next milestone.
2. **The PC box:** do boxed Pokémon follow the party level, or only the six in the party?
3. **Evolution under level sync:** when a Pokémon jumps past its evolution level, does it evolve automatically, or is it
   offered at the next rest?
4. **Class features:** they unlock at party levels. Proposed tiers: 1, 10, 20, 35, 50, 75.

## 3. Origin: region, plus an area within it

Kendon's direction: origins are **regions, with areas inside each region** for more specific origins. These are
perfected as the official set, and DMs can add or customise their own on top.

- The **region** gives a broad feature.
- The **area** gives a specific one.
- A trainer picks one area; the region comes with it.

| Region | Region feature (all areas) |
|---|---|
| Kanto | Classic Grounding: one extra skill proficiency |
| Johto | Tradition: advantage on lore checks about legends and old customs |
| Hoenn | Wild Coasts: at home on water and in forests (swim and climb without checks) |
| Sinnoh | Mythic Roots: knows the legends of time and space; advantage on ruins and history checks |
| Unova | Big City: advantage on Charisma checks with crowds, shops and officials |
| Kalos | Fashion and Mega Lore: recognises Mega Stones and Key Stones on sight |
| Alola | Island Trials: respect from Kahunas; an Alolan-form Pokémon starts at +1 friendship tier |
| Galar | Stadium Culture: advantage on performance checks in a crowd |
| Paldea | Open Academy: one extra language or tool proficiency |

Areas, sketched for three regions. The rest follow the same pattern, still to write:

| Region | Area | Area feature idea |
|---|---|---|
| Kanto | Pallet Town | Professor's Neighbour: starts with a Pokédex and one Rare Candy |
| Kanto | Viridian Forest | Bug Catcher: catch DC −2 against Bug types |
| Kanto | Cerulean City | Water Kid: catch DC −2 against Water types |
| Kanto | Saffron City | Psychic Sensitivity: senses strong Psychic Pokémon nearby |
| Kanto | Cinnabar Island | Lab Ash: knows fossil revival; Fire-resistant upbringing |
| Kanto | Lavender Town | Spirit-Touched: not frightened by Ghost Pokémon; advantage on Wisdom checks in haunted places |
| Johto | Blackthorn City | Dragon Clan: Dragon-type Pokémon obey regardless of level |
| Johto | Ecruteak City | Burned Tower Lore: knows the legendary beasts' tales |
| Johto | Olivine City | Harbour Hand: at home on ships, sailing checks with advantage |
| Hoenn | Fortree City | Treetop: climbing without checks; Flying types +1 friendship tier |
| Hoenn | Slateport City | Market Haggler: shop prices −10% (if the campaign uses shops) |
| Hoenn | Lavaridge Town | Hot Springs: a rest here heals status too |

## 4. Background (where the ability bonuses come from)

SRD 5.2.1 ships four backgrounds. Each gives +2/+1 (or +1/+1/+1) across three listed abilities, two skills and an
origin feat.

| SRD background | Pokémon background | Abilities | Skills | Origin feat (converted) |
|---|---|---|---|---|
| Acolyte | Shrine Keeper (legends, myths) | Int, Wis, Cha | Insight, "Legends" | **Move Tutor's Pupil**: one Pokémon may learn one tutor move |
| Criminal | Ex-Grunt (left Team Rocket / Galactic) | Dex, Con, Int | Sleight of Hand, Stealth | **Lookout**: wins speed-tie rolls for their Pokémon |
| Sage | Lab Assistant (a Professor's aide) | Con, Int, Wis | "Pokémon Lore", History | **Field Researcher**: sees a foe's ability on sight |
| Soldier | Ex-Ranger / Guard | Str, Dex, Con | Athletics, Intimidation | **Hard Hitter**: once per battle, the DM uses the higher of two damage rolls |

More to write: Breeder's Kid, Gym Trainee, Fisher, Contest Kid, Wild Child.

## 5. Classes: build-defining

Kendon's direction: **class effects should be build-defining**, so players have to think about the choice. Each class
below has a **core mechanic** that changes how its trainer battles, plus features at the party-level tiers (§2.4). All
numbers are first guesses for playtesting; balance is TBD.

| Pokémon class (SRD) | Core mechanic | Tier ideas (party level 10 / 35 / 75) |
|---|---|---|
| **Ace Trainer** (Fighter) | **Type Ace:** pick a type; your Pokémon of that type get 2× STAB instead of 1.5× | 10: +1 to the best stat on entry · 35: a second Type Ace · 75: Type Ace moves can't miss |
| **Wild Child** (Barbarian) | **Frenzy:** below half HP, your Pokémon get +2 Attack and can't be forced out | 10: Frenzy also blocks status · 35: recoil halved · 75: survive one KO at 1 HP per battle |
| **Black Belt** (Monk) | **Focus:** each Pokémon may give one move +1 priority per battle | 10: Fighting moves ignore 1 Defense stage · 35: Focus twice · 75: contact moves hit twice at 50% |
| **Scout** (Rogue) | **Ambush:** the first hit on a foe that hasn't acted this turn is a critical hit | 10: switching out doesn't use the turn · 35: steal held items on Ambush · 75: Ambush every turn a foe is slower |
| **Pokémon Ranger** (Ranger) | **Capture Styler:** catch DC −5 in favoured terrain; can borrow one wild Pokémon for a battle | 10: second terrain · 35: borrowed Pokémon at party level · 75: calm a wild Pokémon without battle |
| **Breeder** (Druid) | **Raised Right:** your Pokémon get +10% max HP and can learn any egg move | 10: friendship gains doubled · 35: +1 to all stats at max friendship · 75: hidden abilities unlockable |
| **Medic** (Cleric) | **Field Medic:** once per turn, use a healing item without using a Pokémon's action | 10: revive at 50% · 35: cure an ally's status on switch-in · 75: one mid-battle full restore |
| **Guardian** (Paladin) | **Bodyguard:** your Pokémon can take a hit aimed at an ally, at −25% damage | 10: Bodyguard twice per battle · 35: allies' Pokémon resist the first super-effective hit · 75: aura of +1 Defense to all allies |
| **Coordinator** (Bard) | **Showtime:** status moves +1 priority; a different move each turn builds a combo (+10% per step) | 10: combos also raise accuracy · 35: one ally may use your combo · 75: combo cap removed |
| **Researcher** (Wizard) | **Move Library:** your Pokémon know 6 moves and pick 4 at battle start | 10: see foes' abilities and items · 35: swap one move mid-battle · 75: one move of any type from the Library |
| **Aura Guardian** (Sorcerer) | **Read Aura:** once per turn, see one foe's chosen move before you choose | 10: twice per turn · 35: an Aura Sphere–style attack any Pokémon can use · 75: see all choices |
| **Chosen** (Warlock) | **Patron:** pact with one Legendary; gain its boon (a DM-written rule) | 10: patron's signature move once per day · 35: patron's ability on one Pokémon · 75: the patron answers a call once per campaign |

Specialties (SRD has one subclass per class) narrow a class further, e.g. a Fire Ace Trainer or a Desert Ranger. They
come after the core classes.

## 6. Party synergies (automatic)

Kendon's direction: a synergy affects **only the Pokémon it involves**.
- 3+ Pokémon of one type: those Pokémon's moves of that type get a small boost, not the rest of the team.
- A full Eeveelution team: the Eeveelutions get the bonus.
- Pairs (Plusle + Minun, Latias + Latios, Volbeat + Illumise, Solrock + Lunatone, Throh + Sawk): the pair gets it.

To confirm: the synergy is **counted across the whole party** (team-building matters) and **applies to the matching
Pokémon while they're on the field**. Needs two new rule conditions: "party has N of type X", and "party contains
species A and B".

## Kendon's answers (2026-10-27)

1. **One class or multiclassing?** For now just one class.
2. **Trainer levels?** No trainer level: Pokémon level only. The whole party sits at a set level that milestones raise,
   with all Pokémon and players at the same level and opponents the same, a little lower or a little higher. Open: what
   happens to low-level wild catches (see §2).
3. **Origins?** Perfect them as regions, plus areas within regions for more specific origins; DMs add or customise more
   as needed.
4. **Ability scores on the Pokémon side?** Good as a toggle; probably not battle, maybe other things.
5. **Class strength?** Build-defining; players should really think about it.
6. **Synergies?** Only the Pokémon affected by them.

---

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC,
available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0
International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
