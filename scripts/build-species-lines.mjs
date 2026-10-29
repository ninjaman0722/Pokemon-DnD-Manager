// Writes src/engine/data/speciesLines.json from PokéAPI (the data source rule): what the campaign roster
// (DOCS/encounters/DESIGN.md §1) groups and filters species by.
//   species: { "<National Dex number>": [evolution chain id, pre-evolution's dex number or 0, generation,
//              flags (1 legendary, 2 mythical), [regional Pokédex keys], capture rate] }
//   battleForms: species ids of forms that exist only in battle (Megas, Primal, Gigantamax, Zen Mode...)
// Forms take their species' row (raichu-alola sits in Raichu's line); the form list itself is pokeapiSpecies.json.
// The GraphQL mirror has every species (1025, Oct 2026); it lags REST for new forms, so a form it lacks counts
// as a battle form when its slug says so (-mega, -primal, -gmax).
// Run: node scripts/build-species-lines.mjs   (after build-pokeapi-species.mjs)
import { readFileSync, writeFileSync } from 'node:fs';

// Regional Pokédexes, merged per region (a game's original and updated dex are one region here)
const DEX_GROUP = {
  kanto: 'kanto', 'original-johto': 'johto', 'updated-johto': 'johto', hoenn: 'hoenn', 'updated-hoenn': 'hoenn',
  'original-sinnoh': 'sinnoh', 'extended-sinnoh': 'sinnoh', 'original-unova': 'unova', 'updated-unova': 'unova',
  'kalos-central': 'kalos', 'kalos-coastal': 'kalos', 'kalos-mountain': 'kalos', 'original-alola': 'alola',
  'updated-alola': 'alola', galar: 'galar', 'isle-of-armor': 'isle-of-armor', 'crown-tundra': 'crown-tundra',
  hisui: 'hisui', paldea: 'paldea', kitakami: 'kitakami', blueberry: 'blueberry',
};

const query = `{
  s: pokemon_v2_pokemonspecies(order_by: {id: asc}) { id evolution_chain_id evolves_from_species_id generation_id is_legendary is_mythical capture_rate
    pokemon_v2_pokemondexnumbers { pokemon_v2_pokedex { name } } }
  f: pokemon_v2_pokemonform(where: {_or: [{is_mega: {_eq: true}}, {is_battle_only: {_eq: true}}]}) { pokemon_v2_pokemon { name } }
}`;
const res = await fetch('https://beta.pokeapi.co/graphql/v1beta', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }),
});
if (!res.ok) throw new Error(`PokéAPI GraphQL: HTTP ${res.status}`);
const { data } = await res.json();

const species = {};
for (const s of data.s) {
  const dexes = [...new Set(s.pokemon_v2_pokemondexnumbers.map(d => DEX_GROUP[d.pokemon_v2_pokedex.name]).filter(Boolean))];
  species[s.id] = [s.evolution_chain_id, s.evolves_from_species_id || 0, s.generation_id, (s.is_legendary ? 1 : 0) | (s.is_mythical ? 2 : 0), dexes, s.capture_rate];
}

const battleOnly = new Set(data.f.map(f => f.pokemon_v2_pokemon.name));
const rows = JSON.parse(readFileSync(new URL('../src/engine/data/pokeapiSpecies.json', import.meta.url), 'utf8')).pokemon;
const battleForms = rows
  .filter(([slug, pokemonId, dex]) => pokemonId !== dex && (battleOnly.has(slug) || /-(mega|primal|gmax)(-|$)/.test(slug)))
  .map(([slug]) => slug);

const dest = new URL('../src/engine/data/speciesLines.json', import.meta.url);
writeFileSync(dest, JSON.stringify({ species, battleForms }) + '\n');
console.log(`speciesLines.json: ${Object.keys(species).length} species, ${battleForms.length} battle forms`);
