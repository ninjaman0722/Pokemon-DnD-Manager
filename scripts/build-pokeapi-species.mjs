// Writes src/engine/data/pokeapiSpecies.json from PokéAPI (the data source rule: PokéAPI is the foundation for
// species and forms). One row per PokéAPI `pokemon` (every variety, forms included):
//   [slug, pokemon id, National Dex number of its species, types]
// The default variety of a species is the row whose pokemon id equals its dex number; every other row is a form
// whose base species is that default row (TARGET.md: a form is a species row with base_species_id).
// Run: node scripts/build-pokeapi-species.mjs
import { writeFileSync } from 'node:fs';

const query = '{ pokemon_v2_pokemon(order_by: {id: asc}) { id name pokemon_species_id pokemon_v2_pokemontypes(order_by: {slot: asc}) { pokemon_v2_type { name } } } }';
const res = await fetch('https://beta.pokeapi.co/graphql/v1beta', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }),
});
if (!res.ok) throw new Error(`PokéAPI GraphQL: HTTP ${res.status}`);
const rows = (await res.json()).data.pokemon_v2_pokemon.map(p => [p.name, p.id, p.pokemon_species_id, p.pokemon_v2_pokemontypes.map(t => t.pokemon_v2_type.name)]);
const dest = new URL('../src/engine/data/pokeapiSpecies.json', import.meta.url);
writeFileSync(dest, JSON.stringify({ pokemon: rows }) + '\n');
console.log(`pokeapiSpecies.json: ${rows.length} pokemon, ${rows.filter(r => r[1] !== r[2]).length} forms`);
