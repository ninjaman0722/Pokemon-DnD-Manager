// Cross-checks Pokémon Showdown's moves against PokéAPI (two independent sources: our hallucination guard).
// Prints every move where priority, crit, drain/recoil, hit count, type, power, accuracy, PP or target disagree, and
// every battle-only form in src/engine/data/psPokedex.json whose stats, types, ability or weight differ from PokéAPI's
// /pokemon/<form> (or that PokéAPI lacks). The app uses PokéAPI's value where both have one (DOCS/DATA_SOURCES.md).
// Usage: npm run check:ps-data [-- /path/to/pokemon-showdown]
// PokéAPI responses are cached under $TMPDIR/pokeapi-moves and $TMPDIR/pokeapi-forms (never committed; not a runtime dependency).
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const psRoot = process.argv[2] || join(homedir(), 'Projects/reference/pokemon-showdown');
const { Moves } = await import(pathToFileURL(join(psRoot, 'data/moves.ts')).href);
const cacheDir = join(process.env.TMPDIR || tmpdir(), 'pokeapi-moves');
mkdirSync(cacheDir, { recursive: true });

const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
async function cached(name, url) {
  const file = join(cacheDir, `${name}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const json = await res.json();
  writeFileSync(file, JSON.stringify(json));
  return json;
}

const index = await cached('_index', 'https://pokeapi.co/api/v2/move?limit=3000');
const apiName = Object.fromEntries(index.results.map(r => [toID(r.name), r.name]));
const SKIP = new Set(['CAP', 'LGPE', 'Custom', 'Future', 'Unobtainable', 'Gigantamax']);
const ids = Object.keys(Moves).filter(id => !SKIP.has(Moves[id].isNonstandard) && !Moves[id].isZ && !Moves[id].isMax && apiName[id]);

const api = {};
for (let i = 0; i < ids.length; i += 16) {
  await Promise.all(ids.slice(i, i + 16).map(async id => { api[id] = await cached(apiName[id], `https://pokeapi.co/api/v2/move/${apiName[id]}`); }));
}

// PokéAPI move target -> PS target. PokéAPI's selected-pokemon covers PS normal (adjacent) and any (any distance).
const TARGETS = {
  'selected-pokemon': ['normal', 'any'], 'selected-pokemon-me-first': ['adjacentFoe'], ally: ['adjacentAlly'],
  'user-or-ally': ['adjacentAllyOrSelf'], user: ['self'], 'random-opponent': ['randomNormal'],
  'all-opponents': ['allAdjacentFoes'], 'all-other-pokemon': ['allAdjacent'], 'entire-field': ['all'],
  'opponents-field': ['foeSide'], 'users-field': ['allySide'], 'user-and-allies': ['allyTeam', 'allies', 'allySide'], 'all-allies': ['allies'],
  'specific-move': ['scripted'], 'all-pokemon': ['all'], 'fainting-pokemon': ['adjacentAlly']
};
const mismatches = [];
for (const id of ids) {
  const m = Moves[id], a = api[id], meta = a.meta || {};
  const ps = {
    type: m.type.toLowerCase(),
    power: m.basePower || null,
    accuracy: m.accuracy === true ? null : m.accuracy,
    pp: m.pp,
    priority: m.priority || 0,
    // PokéAPI crit_rate is the stage above normal; 6 means "always crits"
    crit: m.willCrit ? 6 : Math.max(0, (m.critRatio || 1) - 1),
    // PokéAPI drain: + percent drained, - percent recoil
    drain: m.drain ? Math.round(100 * m.drain[0] / m.drain[1]) : m.recoil ? -Math.round(100 * m.recoil[0] / m.recoil[1]) : 0,
    hits: Array.isArray(m.multihit) ? m.multihit.join('-') : m.multihit ? `${m.multihit}-${m.multihit}` : '-'
  };
  const pk = {
    type: a.type?.name,
    // Newer PokéAPI entries use 0 where older ones (and PS) have no power / no accuracy check
    power: a.power || null,
    accuracy: a.accuracy || null,
    pp: a.pp,
    priority: a.priority,
    crit: meta.crit_rate ?? 0,
    drain: meta.drain ?? 0,
    hits: meta.min_hits ? `${meta.min_hits}-${meta.max_hits}` : '-'
  };
  const diff = Object.keys(ps).filter(k => ps[k] !== pk[k]).map(k => `${k} PS=${ps[k]} PokéAPI=${pk[k]}`);
  if (a.target?.name && !(TARGETS[a.target.name] || []).includes(m.target)) diff.push(`target PS=${m.target} PokéAPI=${a.target.name}`);
  if (diff.length) mismatches.push(`${id}: ${diff.join('; ')}`);
}
console.log(`Compared ${ids.length} moves (PS standard + Past that PokéAPI also has). ${mismatches.length} disagree:`);
for (const line of mismatches) console.log(`  ${line}`);

// Battle-only forms (Megas, Primals, Ultra Necrozma, Crowned, Ogerpon / Terapagos): PS data vs PokéAPI /pokemon/<form>
const pokedex = JSON.parse(readFileSync(new URL('../src/engine/data/psPokedex.json', import.meta.url), 'utf8'));
const formsDir = join(process.env.TMPDIR || tmpdir(), 'pokeapi-forms');
mkdirSync(formsDir, { recursive: true });
async function cachedForm(name) {
  const file = join(formsDir, `${name}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${name}`);
  const json = res.ok ? await res.json() : null;
  writeFileSync(file, JSON.stringify(json));
  return json;
}
const abilityId = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const formLines = [];
const forms = Object.values(pokedex.forms);
for (const f of forms) {
  // PokéAPI names Ogerpon's mask forms 'ogerpon-wellspring-mask'
  const a = await cachedForm(f.name.toLowerCase()) || await cachedForm(`${f.name.toLowerCase()}-mask`);
  if (!a) { formLines.push(`${f.name}: not in PokéAPI (PS data used)`); continue; }
  const stats = Object.fromEntries(a.stats.map(s => [s.stat.name, s.base_stat]));
  const diff = [];
  for (const k of Object.keys(f.base_stats)) if (stats[k] !== f.base_stats[k]) diff.push(`${k} PS=${f.base_stats[k]} PokéAPI=${stats[k]}`);
  const types = a.types.map(t => t.type.name).join('/');
  if (types !== f.types.join('/')) diff.push(`types PS=${f.types.join('/')} PokéAPI=${types}`);
  const ability = a.abilities.find(x => !x.is_hidden)?.ability.name || a.abilities[0]?.ability.name;
  if (ability !== abilityId(f.ability)) diff.push(`ability PS=${abilityId(f.ability)} PokéAPI=${ability ?? 'none (PS used)'}`);
  if (Math.abs(a.weight / 10 - f.weight) > 0.01) diff.push(`weight PS=${f.weight} PokéAPI=${a.weight / 10}`);
  if (diff.length) formLines.push(`${f.name}: ${diff.join('; ')}`);
}
console.log(`\nCompared ${forms.length} battle-only forms. ${formLines.length} differ or are missing:`);
for (const line of formLines) console.log(`  ${line}`);

// The engine's type chart (src/engine/TypeDictionary.ts, hardcoded so the engine stays synchronous) vs PokéAPI's
// /type/<name> damage_relations
const { TypeEffectiveness } = await import(new URL('../src/engine/TypeDictionary.ts', import.meta.url).href);
const typeLines = [];
for (const [type, rel] of Object.entries(TypeEffectiveness)) {
  const file = join(formsDir, `_type-${type}.json`);
  const a = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : await (await fetch(`https://pokeapi.co/api/v2/type/${type}`)).json();
  writeFileSync(file, JSON.stringify(a));
  const names = list => list.map(t => t.name).sort().join(',');
  const pairs = [['weak_to', 'double_damage_from'], ['resistant_to', 'half_damage_from'], ['immune_to', 'no_damage_from']];
  for (const [ours, theirs] of pairs) {
    if ([...rel[ours]].sort().join(',') !== names(a.damage_relations[theirs])) typeLines.push(`${type} ${ours}: app=${[...rel[ours]].sort()} PokéAPI=${names(a.damage_relations[theirs])}`);
  }
}
console.log(`\nCompared the type chart (${Object.keys(TypeEffectiveness).length} types). ${typeLines.length} differ:`);
for (const line of typeLines) console.log(`  ${line}`);
