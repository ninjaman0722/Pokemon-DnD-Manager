# Trainer identity: D&D → Pokémon conversion (DRAFT for Kendon to mark up)

Status: **draft; only section 1 (ability scores) is decided and built.** Cross out, rename and rewrite freely. Code for classes, origins and backgrounds
waits until this is marked up. Ability scores (section 1) are being built now, because they stand on their own.

Source: the D&D System Reference Document 5.2.1, which is free to adapt under CC-BY-4.0 (attribution at the end).
Anything that exists only in the paid books may be used as inspiration, but must not be copied word for word. The same
goes for fan systems such as Pokémon Tabletop United: ideas are fine, their text is not.

## How it fits the app (no new engine needed)

Every class, origin, background and feat is a homebrew entry in one editor shell, like Moves or Items. Each one has:
- a name and a description (tabletop text; this is enough to be usable);
- ability score changes (optional);
- **battle rules** (optional): the same trigger + conditions + actions rules every ability and item uses. A trainer's
  rules reach their own Pokémon in battle (the engine already reads trainer skills).

You can therefore write "Ace Trainer" as pure roleplay text today, and give it a battle effect later.

SRD 5.2.1's own layout is a good fit and is used below:
- **Species** gives traits, but no ability bonuses.
- **Background** gives the ability bonuses, an origin feat and skills.
- **Class** gives the main features and progression.

## 1. Ability scores (BUILT, Oct 27 2026)

**Built:** `trainers.ability_scores {str, dex, con, int, wis, cha}` (missing = 10) and the campaign settings
`ability_score_method` ('standard_array' | 'point_buy' | 'manual', default manual) and `players_edit_ability_scores`
(default true), set in Home > Campaign Settings. Maths in `src/utils/abilityScores.ts`; the card is
`organisms/AbilityScoresCard` on the DM Trainer Manager (free edit) and the player's Trainer tab (edits follow the
method: array picker, point-buy counter with points left, or number inputs). `firestore.rules` lets a player write
`ability_scores` only while the campaign allows it, and only scores that fit the method. Screens:
`DOCS/design/screens/rollout/ability-scores/`. The open question below is still open.

Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma on the trainer sheet.
- Modifier = floor((score − 10) / 2), shown as +2 / −1. The app never rolls; it shows the modifier for the table.
- **Creation:** the standard array (15, 14, 13, 12, 10, 8) or point buy (27 points), chosen per campaign. The DM can
  always edit.
- Players can see their own scores. Whether players may edit them is a campaign setting, like the Bag & money setting.

Open question: should any score touch the Pokémon side? Ideas:
- add a modifier to the catch d20 (Dexterity for the throw, or Wisdom for reading the Pokémon);
- Charisma for friendship gains;
- Constitution for trainer HP, if trainers ever take hits.

None of these is planned until you say so.

## 2. Origin (D&D species → home region)

The Pokémon world is human, so "species" becomes **where the trainer grew up**. In SRD 5.2.1, species gives no ability
bonuses, so origins only give flavour and a small feature.

| SRD species (for reference) | Origin | Flavour feature idea | Possible battle effect (optional) |
|---|---|---|---|
| Human | Kanto | Adaptable: one extra skill | none |
| Dwarf | Johto (Blackthorn / mountains) | At home underground and in caves | Rock/Ground Pokémon: hazards hurt them less? |
| Elf | Hoenn (Fortree / forests) | Keen senses, sleeps lightly | none |
| Halfling | Sinnoh (small-town Twinleaf) | Lucky: reroll a natural 1 once per session (table rule) | none |
| Gnome | Unova (Castelia tinkerers) | Knack for gadgets (Pokédex, PC) | none |
| Dragonborn | Kalos (Dragon-clan lineage, or Johto's Dragon Clan) | Dragon affinity | Dragon-type Pokémon: +friendship gain? |
| Goliath | Galar (Hammerlocke / highlands) | Powerful build | none |
| Orc | Paldea (Area Zero frontier) | Relentless: stays up once at 1 HP (trainer, table rule) | none |
| Tiefling | Alola (spiritual island heritage) | Island guardian ties | Alolan forms: small bonus? |

Alternative to tables of regions: let the DM write their own origins, with these as samples.

## 3. Background (where the ability bonuses come from)

SRD 5.2.1 ships four backgrounds. Each gives +2/+1 (or +1/+1/+1) across three listed abilities, two skills and an
origin feat. Pokémon versions:

| SRD background | Pokémon background | Abilities | Skills | Origin feat (converted) |
|---|---|---|---|---|
| Acolyte | Shrine Keeper (Sinnoh myths, legendary lore) | Int, Wis, Cha | Insight, Religion → "Legends" | Magic Initiate → **Move Tutor's Pupil**: one Pokémon may learn one tutor move |
| Criminal | Ex-Grunt (left Team Rocket / Galactic) | Dex, Con, Int | Sleight of Hand, Stealth | Alert → **Lookout**: the trainer's lead Pokémon gets the speed-tie roll in their favour? |
| Sage | Lab Assistant (a Professor's aide) | Con, Int, Wis | Arcana → "Pokémon Lore", History | Magic Initiate → **Field Researcher**: sees one extra fact in the Pokédex (hidden ability, etc.) |
| Soldier | Ex-Ranger / Guard | Str, Dex, Con | Athletics, Intimidation | Savage Attacker → **Hard Hitter**: once per battle, the DM uses the higher of two damage rolls |

More backgrounds are easy to write: Breeder's Kid, Gym Trainee, Fisher, Contest Kid, Wild Child.

## 4. Classes (trainer archetypes)

The 12 SRD classes, with the role kept and the theme moved into the Pokémon world. "Battle effect" ideas are deliberately
small, so a class flavours battles rather than dominates them.

| SRD class | Pokémon class | Main ability | Theme | Possible battle effect (optional) |
|---|---|---|---|---|
| Fighter | Ace Trainer | Str / Dex | Disciplined all-round battler | Pokémon get +1 to a chosen stat stage at battle start, once per day |
| Barbarian | Wild Child / Hiker | Str / Con | Raised alongside wild Pokémon | When their Pokémon is below half HP, its physical moves hit harder (Guts-like) |
| Monk | Black Belt | Dex / Wis | Trains with Fighting types, body and spirit | Fighting-type moves of their Pokémon: crit stage +1 |
| Rogue | Thief / Scout | Dex | Sneaky, quick | Their Pokémon act first on speed ties; Thief/Covet always succeed? |
| Ranger | Pokémon Ranger | Dex / Wis | Protects the wild, uses Capture Stylers | Catch DC bonus against wild Pokémon in their favoured terrain |
| Druid | Breeder | Wis | Raises and cares for Pokémon | Faster friendship gain; healing items heal more |
| Cleric | Medic (Pokémon Center Nurse) | Wis | Healer of Pokémon | Can revive a fainted Pokémon once per day outside battle |
| Paladin | Gym Challenger / Guardian | Str / Cha | Sworn to a code, protects allies | Allies' Pokémon take less damage from the first hit each battle |
| Bard | Coordinator / Performer | Cha | Contests, showmanship | Their Pokémon's status moves get +1 priority once per battle? |
| Wizard | Researcher / Professor | Int | Knowledge, many techniques | Their Pokémon can know a 5th move, choosing 4 each battle |
| Sorcerer | Aura Guardian | Cha | Innate aura (Lucario lore) | Once per battle, see an opponent's move before choosing |
| Warlock | Chosen (bonded to a Legendary / Mythical) | Cha | A pact with a legendary Pokémon | A patron boon, chosen per Legendary (DM-written rule) |

Subclasses (SRD has one per class) could become **specialties**: a type specialist (Fire Ace Trainer), a terrain
specialist, and so on. This is where "Trainer Skills" and a level-based skill tree fit: class features unlock at trainer
levels, like D&D.

## 5. Party synergies (separate from identity, automatic)

These switch on by themselves while the party matches, with no class needed:
- 3+ Pokémon of one type: that type's moves get a small boost.
- A full Eeveelution team.
- Known pairs: Plusle + Minun, Latias + Latios, Volbeat + Illumise, Solrock + Lunatone, Throh + Sawk.

They need two new rule conditions ("party has N of type X", "party contains species A and B"). The rest of the rule
system already exists. A good first battle feature, because they need no class design.

## Questions to answer while marking up

1. One class per trainer, or multiclassing?
   for now just one class
2. Trainer levels: separate from Pokémon levels? What raises them (milestones, badges, XP)?
   im thinking there would be no trainer lvl and just go based on pokemon lvl. this one is interesting. i was thinking that the entire party would be at a set lvl and based on milestones the party would gain however many lvls so all pokemon and all players will be the same lvl, and all opponents will be either the same lvl, a little lower, or a little higher depending. this opens up questions on if the party is lvl 40 would they still encounter low lvl pokemon in the wild then they immediately become lvl 40? theres a few other things i need to think on as well
3. Origins as fixed regions, or DM-written per campaign with these as samples?
   i say we perfect the origins as regions and also areas within regions for more specific origins. then if people want more origins then they can add or customize as needed
4. Should ability scores touch the Pokémon side at all (catching, friendship)?
   honestly this is not a bad idea to have as a toggleable. idk if i want these to modify battle but maybe some other things
5. How strong may a class's battle effect be: flavour-small (as drafted) or build-defining?
   im thinking build defining, i want players to really think on it
6. Synergies: the whole party, or only the Pokémon currently out?
   only the pokemon effected by it

---

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC,
available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0
International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
