# Region import report

Built by `scripts/build-region-imports.mjs` on 2026-10-30. Rows listed here were NOT imported (never guessed);
fix them by hand in the app after importing, or teach the script the pattern. Data: Bulbapedia, CC BY-NC-SA 2.5.

This run: 0 Bulbapedia API requests, 24 cache hits (0 requests = everything came from the cache;
a cold-cache build of FireRed, Platinum and Scarlet made 30 requests, the Paldea pages being shared with build-habitats.mjs).

## FireRed (Kanto)

200 location pages read, 69 with FireRed encounter tables (292 sections, 892 entries), 131 without.

21 rows not imported:

- Celadon Condominiums: Gift Pokémon Eevee (Gift, 25): rate '{{tt|One|Roof}}' doesn't parse
- Cerulean City: Special Jynx (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Cinnabar Lab: Gift Pokémon Omanyte (Helix, 5): rate 'One' doesn't parse
- Cinnabar Lab: Gift Pokémon Kabuto (Dome, 5): rate 'One' doesn't parse
- Cinnabar Lab: Gift Pokémon Aerodactyl (Amber, 5): rate 'One' doesn't parse
- Cinnabar Lab: Special Pokémon Seel (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Cinnabar Lab: Special Pokémon Electrode (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Cinnabar Lab: Special Pokémon Tangela (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Fighting Dojo: Gift Pokémon Hitmonlee (Gift, 25): rate '{{tt|One|Only one of the two can be picked}}' doesn't parse
- Fighting Dojo: Gift Pokémon Hitmonchan (Gift, 25): rate '{{tt|One|Only one of the two can be picked}}' doesn't parse
- Kanto Route 11: Special Nidorina (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Kanto Route 18: Special Lickitung (Trade, Same as the traded Pokémon): level 'Same as the traded Pokémon' doesn't parse
- Kanto Route 2: Special Mr. Mime (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Kanto Route 4: Gift Pokémon Magikarp (Gift, 5): rate 'Purchase for {{PDollar}}500' doesn't parse
- Professor Oak's Laboratory: First partner Pokémon Bulbasaur (Gift, 5): rate 'One' doesn't parse
- Professor Oak's Laboratory: First partner Pokémon Charmander (Gift, 5): rate 'One' doesn't parse
- Professor Oak's Laboratory: First partner Pokémon Squirtle (Gift, 5): rate 'One' doesn't parse
- Silph Co.: Gift Pokémon Lapras (Gift, 25): rate 'One' doesn't parse
- Underground Path (Kanto Routes 5–6): Gift Pokémon Nidoran♀ (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Vermilion City: Special Farfetch'd (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Water Labyrinth: Gift Pokémon Togepi (Egg, 5): rate 'One' doesn't parse

## Platinum (Sinnoh)

196 location pages read, 63 with Platinum encounter tables (443 sections, 1130 entries), 133 without.

18 rows not imported:

- Eterna City: Gift Pokémon Togepi (Egg, 1): rate '{{tt|One|Gift from Cynthia after clearing Team Galactic HQ}}' doesn't parse
- Eterna Condominiums: Special Chatot (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Hearthome City: Gift Pokémon Eevee (Gift, 20): rate 'One' doesn't parse
- Iron Island: Interior · B2F 2 · Gift Pokémon Riolu (Egg, 1): rate '{{tt|One|Gift from Riley after defeating the two Galactic Grunts}}' doesn't parse
- Oreburgh City: Special Abra (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Oreburgh Mining Museum:  Omanyte (Helix, 20): rate 'Fossil' doesn't parse
- Oreburgh Mining Museum:  Kabuto (Dome, 20): rate 'Fossil' doesn't parse
- Oreburgh Mining Museum:  Aerodactyl (Amber, 20): rate 'Fossil' doesn't parse
- Oreburgh Mining Museum:  Lileep (Root, 20): rate 'Fossil' doesn't parse
- Oreburgh Mining Museum:  Anorith (Claw, 20): rate 'Fossil' doesn't parse
- Oreburgh Mining Museum:  Cranidos (Skull, 20): rate 'Fossil' doesn't parse
- Oreburgh Mining Museum:  Shieldon (Armor, 20): rate 'Fossil' doesn't parse
- Sinnoh Route 201: First partner Pokémon Turtwig (Gift, 5): rate 'One' doesn't parse
- Sinnoh Route 201: First partner Pokémon Chimchar (Gift, 5): rate 'One' doesn't parse
- Sinnoh Route 201: First partner Pokémon Piplup (Gift, 5): rate 'One' doesn't parse
- Sinnoh Route 226: Special Magikarp (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Snowpoint City: Special Haunter (Trade, The same as the traded Pokémon): level 'The same as the traded Pokémon' doesn't parse
- Veilstone City: Gift Pokémon Porygon (Gift, 25): rate 'One' doesn't parse

## Scarlet (Paldea)

100 location pages read, 31 with Scarlet encounter tables (173 sections, 1806 entries), 69 without.

1 rows not imported:

- West Province (Area Three): Grassland Lilligant (28-35): weight '?' doesn't parse
