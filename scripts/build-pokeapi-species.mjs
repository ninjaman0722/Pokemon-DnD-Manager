// Writes src/engine/data/pokeapiSpecies.json from PokéAPI (the data source rule: PokéAPI is the foundation for
// species and forms). One row per PokéAPI `pokemon` (every variety, forms included):
//   [slug, pokemon id, National Dex number of its species, types]
// The default variety of a species is the row whose pokemon id equals its dex number; every other row is a form
// whose base species is that default row (TARGET.md: a form is a species row with base_species_id).
// Source: the REST list (/api/v2/pokemon) is the authority for which rows exist. The GraphQL mirror gives the rows
// in one query but lags REST (Oct 2026: 1302 rows vs 1351, no Legends Z-A Megas), so every row it lacks is read
// from REST /pokemon/{name} (id, species, types).
// Run: node scripts/build-pokeapi-species.mjs
import { writeFileSync } from 'node:fs';

const json = async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`PokéAPI ${url}: HTTP ${res.status}`);
  return res.json();
};

const query = '{ pokemon_v2_pokemon(order_by: {id: asc}) { id name pokemon_species_id pokemon_v2_pokemontypes(order_by: {slot: asc}) { pokemon_v2_type { name } } } }';
const graph = await json('https://beta.pokeapi.co/graphql/v1beta', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }),
});
const byName = new Map(graph.data.pokemon_v2_pokemon.map(p => [p.name, [p.name, p.id, p.pokemon_species_id, p.pokemon_v2_pokemontypes.map(t => t.pokemon_v2_type.name)]]));

const list = (await json('https://pokeapi.co/api/v2/pokemon?limit=100000')).results;
const missing = list.filter(p => !byName.has(p.name));
for (let i = 0; i < missing.length; i += 10) {
  await Promise.all(missing.slice(i, i + 10).map(async ({ name }) => {
    const p = await json(`https://pokeapi.co/api/v2/pokemon/${name}`);
    const speciesId = Number(p.species.url.match(/\/(\d+)\/?$/)[1]);
    byName.set(name, [p.name, p.id, speciesId, [...p.types].sort((a, b) => a.slot - b.slot).map(t => t.type.name)]);
  }));
}
const rows = list.map(p => byName.get(p.name)).sort((a, b) => a[1] - b[1]);
const dest = new URL('../src/engine/data/pokeapiSpecies.json', import.meta.url);
writeFileSync(dest, JSON.stringify({ pokemon: rows }) + '\n');
console.log(`pokeapiSpecies.json: ${rows.length} pokemon, ${rows.filter(r => r[1] !== r[2]).length} forms (${missing.length} from REST)`);
