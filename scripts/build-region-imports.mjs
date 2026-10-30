// Writes one region file per game into src/engine/data/regions/<game>.json, plus DOCS/encounters/region-import-report.md,
// from Bulbapedia's per-location encounter tables (DOCS/encounters/DESIGN.md §5, phase 5; DOCS/DATA_SOURCES.md
// "Exception: encounter locations and habitats come from Bulbapedia").
//
// Licence: the data is derived from Bulbapedia (https://bulbapedia.bulbagarden.net), CC BY-NC-SA 2.5; each output file
// is shared under the same licence with credit to Bulbapedia (its `_meta`). The app reads these files only; it never
// calls Bulbapedia at runtime.
//
// How a page becomes a location:
//   - The game's location pages come from its categories (GAMES below). A page with no rows for the game is skipped.
//   - Rows are the game's catch template ({{catch/entryfl}} FireRed/LeafGreen, {{Catch/entry4}} Diamond/Pearl/Platinum,
//     {{Catch/entry9}} Scarlet/Violet), kept only where the game's own column says 'yes'.
//   - A section is one encounter table: the area heading (1F, B2F...), the {{catch/div}} label (Headbutt Group A,
//     Swarm...) or the SV biome, and the method column (Grass, Surfing, Old Rod...). Each species is one entry with the
//     table's rate as its weight and its level range as fixed levels (the app turns them into party-level offsets in
//     party-level campaigns). A species listed twice in one table is merged (weights added, level ranges joined).
//   - Time-of-day columns become entry conditions: the entry appears in the times its rate is above 0, and when the
//     rates differ by time, `timeWeights` holds the rate per time (Gen IV: morning / day (= day + evening) / night;
//     Scarlet/Violet: the morning/day/evening/night parameters).
//   - Species map to PokéAPI slugs (src/engine/data/pokeapiSpecies.json) by National Dex number; a form label
//     (Alolan, Galarian, Hisuian, Paldean, Tauros breeds) picks its PokéAPI form row.
//   - Rows that don't parse (no rate, an unknown form, an unknown species) are NEVER guessed: they go to the report.
//
// Politeness: one request at a time, at least 1.1 s apart (about 1 request/sec), the habitat import's User-Agent,
// maxlag=5, 25 titles per request, and every raw response cached on disk ($BULBA_CACHE, default $TMPDIR/bulba-cache,
// shared with scripts/build-habitats.mjs), so a re-run makes no requests.
//
// Run: node scripts/build-region-imports.mjs [game ...]   (default: every game in GAMES)
// Add a game: add an entry to GAMES (its categories, catch template, which flag column is the game, and its time columns).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://bulbapedia.bulbagarden.net/w/api.php';
const UA = 'pokemon-dnd-app habitat import; contact kendonkbrown@gmail.com';
const CACHE = process.env.BULBA_CACHE || join(process.env.TMPDIR || tmpdir(), 'bulba-cache');
const BATCH = 25;
mkdirSync(CACHE, { recursive: true });

/**
 * The games. `template`: the catch row template (lowercase, after 'catch/'). `flags`: how many yes/no game columns the
 * row has, `flag`: which one is this game. `times`: the rate columns after the level column, each mapped to the app's
 * times of day (null = one rate column). SV rows are their own shape (see svRows).
 */
export const GAMES = {
  firered: { label: 'FireRed', region: 'Kanto', gen: 3, categories: ['Kanto locations', 'Sevii locations'], template: 'entryfl', flags: 2, flag: 0, times: null },
  platinum: { label: 'Platinum', region: 'Sinnoh', gen: 4, categories: ['Sinnoh locations'], template: 'entry4', flags: 3, flag: 2, times: [['morning'], ['day', 'evening'], ['night']] },
  scarlet: { label: 'Scarlet', region: 'Paldea', gen: 9, categories: ['Paldea locations'], template: 'entry9', sv: true, flag: 0 },
};

// ---------- polite cached API (same shape and cache as build-habitats.mjs) ----------
let requests = 0, cacheHits = 0, last = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(params) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params }).toString();
  const file = join(CACHE, createHash('sha1').update(qs).digest('hex') + '.json');
  if (existsSync(file)) { cacheHits++; return JSON.parse(readFileSync(file, 'utf8')); }
  for (let attempt = 0; attempt < 5; attempt++) {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    requests++;
    let res, body = null, text = '';
    try {
      res = await fetch(`${API}?${qs}`, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
      text = await res.text();
      body = JSON.parse(text);
    } catch (e) { console.warn(`Bulbapedia: ${e.message}; retrying`); await sleep(5000 * (attempt + 1)); continue; }
    if (res.ok && body && !body.error) { writeFileSync(file, text); return body; }
    const retry = Number(res.headers.get('retry-after')) || 5 * (attempt + 1);
    console.warn(`Bulbapedia: HTTP ${res.status} ${body?.error?.code || ''}; retrying in ${retry}s`);
    await sleep(retry * 1000);
  }
  throw new Error(`Bulbapedia request failed: ${qs.slice(0, 200)}`);
}
async function wikitexts(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += BATCH) {
    const batch = titles.slice(i, i + BATCH);
    const body = await api({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: batch.join('|') });
    const q = body.query || {};
    const alias = new Map();
    for (const n of q.normalized || []) alias.set(n.from, n.to);
    for (const r of q.redirects || []) alias.set(r.from, r.to);
    const resolve = t => { let x = t; for (let k = 0; k < 4 && alias.has(x); k++) x = alias.get(x); return x; };
    const byTitle = new Map((q.pages || []).map(p => [p.title, p.missing ? null : p.revisions?.[0]?.slots?.main?.content ?? null]));
    for (const t of batch) out.set(t, byTitle.get(resolve(t)) ?? null);
  }
  return out;
}
async function categoryMembers(cat) {
  const titles = [];
  let cont;
  do {
    const body = await api({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmlimit: '500', cmnamespace: '0', ...(cont ? { cmcontinue: cont } : {}) });
    titles.push(...(body.query?.categorymembers || []).map(m => m.title));
    cont = body.continue?.cmcontinue;
  } while (cont);
  return titles;
}

// ---------- wikitext helpers ----------
export function splitParams(s) {
  const out = []; let depth = 0; let cur = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if ((two === '}}' || two === ']]') && depth > 0) { depth--; cur += two; i++; continue; }
    if (s[i] === '|' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  out.push(cur);
  return out;
}
export function named(params) {
  const o = { _: [] };
  for (const p of params) {
    const m = p.match(/^\s*([\w ]+?)\s*=([\s\S]*)$/);
    if (m && !/[{[]/.test(m[1])) o[m[1].trim()] = m[2].trim(); else o._.push(p.trim());
  }
  return o;
}
/** Plain text of a label: links, <small>, <br>, simple templates. */
export function plain(s) {
  let t = String(s || '').replace(/<br\s*\/?>/gi, ' ').replace(/<\/?small>/gi, '').replace(/<[^>]+>/g, '');
  for (let g = 0; g < 10 && /\{\{[^{}]*\}\}/.test(t); g++) {
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_, body) => {
      const p = splitParams(body).map(x => x.trim());
      const name = p[0].toLowerCase();
      if (name === 'color2' || name === 'colorlink') return p[3] || p[2] || '';
      if (name === 'rt' || name === 'rtn') return `${p[2] || ''} Route ${p[1]}`.trim();
      return p[p.length - 1] || '';
    });
  }
  t = t.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').replace(/&nbsp;/g, ' ').replace(/&#8209;|\u2011/g, '-');
  return t.replace(/\s+/g, ' ').trim();
}
/** '2-5' / '10, 12' / '2-3, 6' / '5' -> {min, max}, or null. */
export function levelRange(s) {
  const nums = String(s || '').replace(/–/g, '-').split(/[,\s]+/).filter(Boolean).flatMap(part => {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    return m ? [Number(m[1]), Number(m[2] ?? m[1])] : [NaN];
  });
  if (!nums.length || nums.some(n => !Number.isFinite(n))) return null;
  return { min: Math.min(...nums), max: Math.max(...nums) };
}
/** '40%' / '40' / 'all=40%' -> 40, or null ('-', '?', empty). */
export function rate(s) {
  const t = String(s ?? '').trim();
  const f = t.match(/^(\d+)\/(\d+)$/); // '15/32' (Great Marsh) -> its percentage
  if (f && Number(f[2])) return Math.round((Number(f[1]) / Number(f[2])) * 10000) / 100;
  const m = t.match(/^(\d+(?:\.\d+)?)%?$/);
  return m ? Number(m[1]) : null;
}

// ---------- species ----------
const SPECIES = JSON.parse(readFileSync(join(ROOT, 'src/engine/data/pokeapiSpecies.json'), 'utf8'));
const ROWS = SPECIES.pokemon; // [slug, pokemonId, dex, types]
const SLUGS = new Set(ROWS.map(r => r[0]));
const BASE_OF_DEX = new Map(ROWS.filter(r => r[1] === r[2]).map(r => [r[2], r[0]]));
const COSMETIC = {
  flabebe: /flower/, floette: /^(red|yellow|orange|blue|white) flower/, florges: /flower/, shellos: /sea/, gastrodon: /sea/,
  deerling: /spring|summer|autumn|winter/, sawsbuck: /spring|summer|autumn|winter/, vivillon: /pattern/, sinistea: /phony|antique/,
  polteageist: /phony|antique/, poltchageist: /counterfeit|artisan/, sinistcha: /unremarkable|masterpiece/, alcremie: /cream|sweet/,
  pyroar: /^female$/, // PokéAPI keeps female Pyroar as a pokemon-form of pyroar-male, not its own row
};
const REGIONAL = { alolan: 'alola', galarian: 'galar', hisuian: 'hisui', paldean: 'paldea' };
/** The PokéAPI slug a row stands for, or {error}. Never guesses: an unknown form label is an error. */
export function speciesSlug(dex, formLabel) {
  const base = BASE_OF_DEX.get(Number(dex));
  if (!base) return { error: `unknown National Dex number ${dex}` };
  if (!formLabel) return { slug: base };
  const l = plain(formLabel).toLowerCase().replace(/[’']/g, '');
  const breed = l.match(/(combat|blaze|aqua) breed/);
  if (breed && SLUGS.has(`${base}-paldea-${breed[1]}-breed`)) return { slug: `${base}-paldea-${breed[1]}-breed` };
  const region = Object.keys(REGIONAL).find(r => l.startsWith(r));
  if (region) {
    const s = `${base}-${REGIONAL[region]}`;
    if (SLUGS.has(s)) return { slug: s };
    const std = [...SLUGS].find(x => x.startsWith(`${s}-`) && x.endsWith('-standard'));
    if (std) return { slug: std };
    return { error: `no PokéAPI row for ${base} ${formLabel}` };
  }
  // A form with its own PokéAPI row: the species stem (the base slug may carry its default form, 'basculin-red-striped',
  // 'lycanroc-midday') plus the label ('Blue-Striped Form' -> basculin-blue-striped, 'Low Key Form' -> toxtricity-low-key)
  const word = l.replace(/\b(form|forme|style)\b/g, '').trim().replace(/\s+/g, '-');
  const parts = base.split('-');
  for (let n = parts.length; n >= 1; n--) {
    const s = `${parts.slice(0, n).join('-')}-${word}`;
    if (SLUGS.has(s)) return { slug: s };
  }
  if (/^(normal|regular|standard|ordinary|base)?$/.test(word)) return { slug: base };
  // Forms PokéAPI has no pokemon row for (cosmetic only: flower colours, sea sides, seasons, wing patterns, teapot
  // authenticity): the species itself, listed per species so nothing else falls through
  const cosmetic = COSMETIC[parts[0]];
  if (cosmetic && cosmetic.test(l)) return { slug: base };
  return { error: `unknown form '${plain(formLabel)}' for ${base}` };
}

// ---------- methods ----------
const METHOD_IDS = [
  [/surf/i, 'surf'], [/rod|fish/i, 'fish'], [/headbutt/i, 'headbutt'], [/rock smash/i, 'rock-smash'],
  [/^(grass|cave|walk|land|tall grass|sand|snow|flowers?|dark grass|bridge|inside|outside)$/i, 'walk'],
];
export const methodId = m => METHOD_IDS.find(([re]) => re.test(m))?.[1];
/** Gen IV dual-slot and other short method codes -> readable section names. */
const METHOD_LABELS = { 'Fish Old': 'Old Rod', 'Fish Good': 'Good Rod', 'Fish Super': 'Super Rod', FR: 'Dual-slot FireRed', LG: 'Dual-slot LeafGreen', R: 'Dual-slot Ruby', S: 'Dual-slot Sapphire', E: 'Dual-slot Emerald' };

// ---------- page parsers ----------
/** Section rows of one page for a Gen I-VIII style game: [{section, method, slug, weight, timeWeights?, levels}] + problems. */
export function classicRows(text, game) {
  const out = [], problems = [];
  const heads = [];
  let pokemonLevel = 0, div = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const h = line.match(/^(={2,6})\s*(.*?)\s*\1$/);
    if (h) {
      const lvl = h[1].length;
      heads.length = lvl; heads[lvl] = plain(h[2]);
      if (/^pok[eé]mon$/i.test(heads[lvl])) pokemonLevel = lvl;
      else if (lvl <= pokemonLevel) pokemonLevel = 0;
      div = '';
      continue;
    }
    if (/^\{\{catch\/header/i.test(line)) { div = ''; continue; }
    const d = line.match(/^\{\{catch\/div\|[^|]*\|(.*)\}\}\s*$/i);
    if (d) { div = plain(d[1]); continue; }
    const m = line.match(/^\{\{catch\/(entry\w+)\|(.*)\}\}\s*$/i);
    if (!m || m[1].toLowerCase() !== game.template) continue;
    const p = named(splitParams(m[2]));
    const pos = p._;
    const [dexRaw, name] = pos;
    const flags = pos.slice(2, 2 + game.flags);
    if (flags[game.flag] !== 'yes') continue;
    const [method, levelsRaw, ...rates] = pos.slice(2 + game.flags);
    const area = heads.slice(pokemonLevel + 1).filter(x => x && !/^generation [ivx]+$/i.test(x)).join(' · ');
    const where = `${area ? area + ' · ' : ''}${div || ''}`;
    const row = `${name} (${method}, ${levelsRaw})`;
    const levels = levelRange(levelsRaw);
    const sp = speciesSlug(Number(String(dexRaw).match(/\d+/)?.[0]), p.form);
    if (sp.error) { problems.push(`${where} ${row}: ${sp.error}`); continue; }
    if (!levels) { problems.push(`${where} ${row}: level '${levelsRaw}' doesn't parse`); continue; }
    let weight, timeWeights;
    if (!game.times || p.all !== undefined) {
      weight = rate(p.all ?? rates[0]);
      if (weight === null) { problems.push(`${where} ${row}: rate '${p.all ?? rates[0] ?? ''}' doesn't parse`); continue; }
    } else {
      const per = game.times.map((_, i) => rate(rates[i]));
      if (per.some(x => x === null)) { problems.push(`${where} ${row}: time rates '${rates.join('|')}' don't parse`); continue; }
      timeWeights = {};
      game.times.forEach((times, i) => times.forEach(t => { timeWeights[t] = per[i]; }));
      weight = Math.max(...per);
    }
    const how = METHOD_LABELS[method] || method;
    const label = [area, div && div.toLowerCase() !== String(how).toLowerCase() ? div : '', div.toLowerCase().includes(String(how).toLowerCase()) ? '' : how].filter(Boolean).join(' · ');
    out.push({ section: label || method || 'Wild', method: methodId(method), slug: sp.slug, weight, timeWeights, levels });
  }
  return { rows: out, problems };
}

const SV_BIOME_NAMES = {
  P: 'Grassland', Fo: 'Forest', T: 'Town', D: 'Desert', Mo: 'Mountain', Sn: 'Snow', Sw: 'Swamp', L: 'Lake', Ri: 'River',
  Oc: 'Ocean', U: 'Underground', Ro: 'Rocky area', Ca: 'Cave', Be: 'Beach', Fl: 'Flower field', Ba: 'Bamboo forest',
  W: 'Wasteland', V: 'Volcano', Mi: 'Mine', Ol: 'Olive grove', Ru: 'Ruins', Cw: 'Cave (wet)', Cs: 'Cave (snow)',
};
const SV_TIMES = ['morning', 'day', 'evening', 'night'];
/** Scarlet/Violet rows: {{Catch/div/9|<biome>}} then {{Catch/entry9|dex[-Form]|Name|Sc|V|levels|weight|all=|morning=..}}. */
export function svRows(text, game) {
  const out = [], problems = [];
  let biome = null;
  for (const line of text.split('\n')) {
    if (/^={2,}/.test(line)) { biome = null; continue; }
    const dm = line.match(/\{\{Catch\/div\/9\|(\w+)/i);
    if (dm) { biome = dm[1]; continue; }
    const em = line.match(/\{\{Catch\/entry9\|(.*)\}\}\s*$/i);
    if (!em) continue;
    const p = named(splitParams(em[1]));
    const [dexRaw, name, sc, v, levelsRaw, weightRaw] = p._;
    if ([sc, v][game.flag] !== 'yes') continue;
    const where = SV_BIOME_NAMES[biome] || (biome ? `biome ${biome}` : 'no biome');
    const row = `${name} (${levelsRaw})`;
    if (!biome || !SV_BIOME_NAMES[biome]) { problems.push(`${where} ${row}: unknown biome`); continue; }
    const sp = speciesSlug(Number(String(dexRaw).match(/\d+/)?.[0]), p.form);
    if (sp.error) { problems.push(`${where} ${row}: ${sp.error}`); continue; }
    const levels = levelRange(levelsRaw);
    if (!levels) { problems.push(`${where} ${row}: level '${levelsRaw}' doesn't parse`); continue; }
    const base = rate(p.all ?? weightRaw);
    if (base === null) { problems.push(`${where} ${row}: weight '${p.all ?? weightRaw ?? ''}' doesn't parse`); continue; }
    let timeWeights;
    if (p.all === undefined && SV_TIMES.some(t => p[t] !== undefined)) {
      timeWeights = {};
      for (const t of SV_TIMES) {
        const r = p[t] === undefined ? base : rate(p[t]);
        if (r === null) { problems.push(`${where} ${row}: ${t} weight '${p[t]}' doesn't parse`); timeWeights = null; break; }
        timeWeights[t] = r;
      }
      if (!timeWeights) continue;
    }
    out.push({ section: where, method: 'overworld', slug: sp.slug, weight: timeWeights ? Math.max(...Object.values(timeWeights)) : base, timeWeights, levels });
  }
  return { rows: out, problems };
}

/** Rows -> sections (merged per species), entries sorted by weight. */
export function toSections(rows) {
  const sections = new Map();
  for (const r of rows) {
    const s = sections.get(r.section) || { name: r.section, method: r.method, entries: new Map() };
    const e = s.entries.get(r.slug);
    if (!e) s.entries.set(r.slug, { speciesId: r.slug, weight: r.weight, levelMin: r.levels.min, levelMax: r.levels.max, ...(r.timeWeights ? { timeWeights: { ...r.timeWeights } } : {}) });
    else {
      if (r.timeWeights || e.timeWeights) {
        const all = new Set([...Object.keys(e.timeWeights || {}), ...Object.keys(r.timeWeights || {})]);
        e.timeWeights = Object.fromEntries([...all].map(t => [t, (e.timeWeights?.[t] ?? e.weight) + (r.timeWeights?.[t] ?? r.weight)]));
      }
      e.weight += r.weight;
      e.levelMin = Math.min(e.levelMin, r.levels.min); e.levelMax = Math.max(e.levelMax, r.levels.max);
    }
    sections.set(r.section, s);
  }
  return [...sections.values()].map(s => {
    const entries = [...s.entries.values()].map(e => {
      const tw = e.timeWeights;
      if (!tw) return e;
      const times = Object.keys(tw).filter(t => tw[t] > 0);
      const same = new Set(times.map(t => tw[t])).size === 1;
      const out = { ...e, weight: Math.max(...Object.values(tw)) };
      delete out.timeWeights;
      if (times.length < Object.keys(tw).length) out.conditions = { time: SV_TIMES.filter(t => times.includes(t)) };
      if (!same) out.timeWeights = Object.fromEntries(SV_TIMES.filter(t => times.includes(t)).map(t => [t, tw[t]]));
      return out;
    }).filter(e => e.weight > 0).sort((a, b) => b.weight - a.weight || a.speciesId.localeCompare(b.speciesId));
    return { name: s.name, ...(s.method ? { method: s.method } : {}), entries };
  }).filter(s => s.entries.length);
}

// ---------- main ----------
async function buildGame(id) {
  const game = GAMES[id];
  const titles = [];
  for (const cat of game.categories) {
    const t = await categoryMembers(cat);
    if (!t.length) console.warn(`${id}: category '${cat}' is empty`);
    titles.push(...t);
  }
  const pages = await wikitexts([...new Set(titles)].sort());
  const locations = [], problems = [];
  let skipped = 0;
  for (const [title, text] of pages) {
    if (!text) { skipped++; continue; }
    const { rows, problems: p } = game.sv ? svRows(text, game) : classicRows(text, game);
    p.forEach(x => problems.push(`${title}: ${x}`));
    const sections = toSections(rows);
    if (!sections.length) { skipped++; continue; }
    locations.push({ name: title, sections });
  }
  locations.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const data = {
    _meta: {
      licence: 'CC BY-NC-SA 2.5 (https://creativecommons.org/licenses/by-nc-sa/2.5/)',
      attribution: 'Encounter tables from Bulbapedia (https://bulbapedia.bulbagarden.net), licensed under CC BY-NC-SA 2.5.',
      source: `Bulbapedia MediaWiki API: the location pages in ${game.categories.map(c => `Category:${c}`).join(', ')}, {{catch/${game.template}}} rows for ${game.label}`,
      built: new Date().toISOString().slice(0, 10),
      builder: 'scripts/build-region-imports.mjs',
    },
    game: id, label: game.label, region: game.region, gen: game.gen,
    locations,
  };
  mkdirSync(join(ROOT, 'src/engine/data/regions'), { recursive: true });
  writeFileSync(join(ROOT, 'src/engine/data/regions', `${id}.json`), JSON.stringify(data) + '\n');
  const nSections = locations.reduce((n, l) => n + l.sections.length, 0);
  const nEntries = locations.reduce((n, l) => n + l.sections.reduce((m, s) => m + s.entries.length, 0), 0);
  return { id, game, locations: locations.length, sections: nSections, entries: nEntries, pages: pages.size, skipped, problems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(GAMES);
  const results = [];
  for (const id of ids) {
    if (!GAMES[id]) throw new Error(`Unknown game '${id}'. Known: ${Object.keys(GAMES).join(', ')}`);
    results.push(await buildGame(id));
    console.log(`${id}: ${results.at(-1).locations} locations, ${results.at(-1).sections} sections, ${results.at(-1).entries} entries, ${results.at(-1).problems.length} unparsed rows`);
  }
  const report = [
    '# Region import report',
    '',
    `Built by \`scripts/build-region-imports.mjs\` on ${new Date().toISOString().slice(0, 10)}. Rows listed here were NOT imported (never guessed);`,
    'fix them by hand in the app after importing, or teach the script the pattern. Data: Bulbapedia, CC BY-NC-SA 2.5.',
    '',
    `This run: ${requests} Bulbapedia API requests, ${cacheHits} cache hits (0 requests = everything came from the cache;`,
    'a cold-cache build of FireRed, Platinum and Scarlet made 30 requests, the Paldea pages being shared with build-habitats.mjs).',
    '',
    ...results.flatMap(r => [
      `## ${r.game.label} (${r.game.region})`,
      '',
      `${r.pages} location pages read, ${r.locations} with ${r.game.label} encounter tables (${r.sections} sections, ${r.entries} entries), ${r.skipped} without.`,
      '',
      ...(r.problems.length ? [`${r.problems.length} rows not imported:`, '', ...r.problems.map(p => `- ${p}`)] : ['Every row parsed.']),
      '',
    ]),
  ].join('\n');
  writeFileSync(join(ROOT, 'DOCS/encounters/region-import-report.md'), report);
  // The app's game list (src/utils/regionImport.ts): every region file present, so adding a game needs no app change
  const dir = join(ROOT, 'src/engine/data/regions');
  const index = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json').map(f => {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    return { game: d.game, label: d.label, region: d.region, gen: d.gen, locations: d.locations.length };
  }).sort((a, b) => a.gen - b.gen || a.label.localeCompare(b.label));
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ _meta: { licence: 'CC BY-NC-SA 2.5', attribution: 'Encounter tables from Bulbapedia (https://bulbapedia.bulbagarden.net), licensed under CC BY-NC-SA 2.5.' }, games: index }, null, 1) + '\n');
  console.log(`Bulbapedia: ${requests} requests, ${cacheHits} cache hits`);
}
