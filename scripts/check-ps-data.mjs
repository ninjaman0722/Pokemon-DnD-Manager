// Cross-checks Pokémon Showdown's moves against PokéAPI (two independent sources: our hallucination guard).
// Prints every move where priority, crit, drain/recoil, hit count, type, power, accuracy or PP disagree.
// Usage: npm run check:ps-data [-- /path/to/pokemon-showdown]
// PokéAPI responses are cached under $TMPDIR/pokeapi-moves (never committed; not a runtime dependency).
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
  if (diff.length) mismatches.push(`${id}: ${diff.join('; ')}`);
}
console.log(`Compared ${ids.length} moves (PS standard + Past that PokéAPI also has). ${mismatches.length} disagree:`);
for (const line of mismatches) console.log(`  ${line}`);
