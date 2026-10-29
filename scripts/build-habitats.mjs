// Writes src/engine/data/habitats.json and DOCS/encounters/habitat-import-report.md from Bulbapedia
// (DOCS/DATA_SOURCES.md "Exception: encounter locations and habitats come from Bulbapedia"; DOCS/encounters/DESIGN.md §2).
//
// Licence: the data is derived from Bulbapedia (https://bulbapedia.bulbagarden.net), CC BY-NC-SA 2.5, and the output
// file is shared under the same licence with credit to Bulbapedia.
//
// Sources (MediaWiki API, wikitext only):
//   1. "List of Pokémon by National Pokédex number": dex number -> Bulbapedia name (page titles) and regional forms.
//   2. "<Name> (Pokémon)" for every species: the "Game locations" section's {{Availability/...}} templates, one entry
//      per game (Gen I-IX, DLC, Legends: Arceus, Legends: Z-A). Each line is "locations (method)", optionally tagged
//      <small>('''Alolan Form''')</small>.
//   3. Every Paldea / Kitakami / Blueberry Academy location page: its {{Catch/entry9}} rows sit under a
//      {{Catch/div/9|<biome>}} divider, so Scarlet/Violet (and DLC) biomes map directly (SV_BIOMES below). Scarlet/Violet
//      lines on species pages are therefore used only for the wild/story flag, not for habitats.
//
// Mapping (the tables below are the documentation; DOCS/encounters/habitat-import-report.md lists what didn't map):
//   - The method decides first: Surf / fishing -> Ocean when the place is sea-like (SEA_PLACES), else Lake/River;
//     Dive / seaweed -> Underwater; Rock Smash -> Cave in a cave-like place, else Mountain; Headbutt / honey trees -> Forest;
//     Gen V flying shadows -> Sky.
//   - Otherwise the location name decides (PLACES: exact names first, then KEYWORDS). A plain route with no keyword is
//     Grassland (walking in tall grass). Legends: Arceus area headers ("Alabaster Icelands:") are a fallback context.
//   - Anything with no habitat is NEVER guessed: it goes in the report.
// Legends: Z-A and its Mega Dimension DLC count only when a species has no other rows (FALLBACK_GAMES).
// Ranking: each game spreads a weight of 1 over the habitat hits it gives a species; a species keeps the habitats whose
// total weight is at least KEEP_SHARE of its top habitat (always at least one), most frequent first, at most MAX_KEEP.
// Status: 'wild' (any wild row), 'gift/story-only' (only one-off / gift / prize rows; habitats from those story places),
// 'unobtainable-in-wild' (only trade / evolve / breed / transfer; habitats from the pre-evolution Bulbapedia names).
//
// Politeness: one request at a time, at least 1.1 s apart, a descriptive User-Agent, maxlag=5, 25 titles per request,
// and every raw response cached on disk ($BULBA_CACHE, default $TMPDIR/bulba-cache), so a re-run makes no requests.
// Run: node scripts/build-habitats.mjs
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const API = 'https://bulbapedia.bulbagarden.net/w/api.php';
const UA = 'pokemon-dnd-app habitat import; contact kendonkbrown@gmail.com';
const CACHE = process.env.BULBA_CACHE || join(process.env.TMPDIR || tmpdir(), 'bulba-cache');
const KEEP_SHARE = 0.3;
const MAX_KEEP = 4;
// 50 titles of ~70 KB wikitext each made Bulbapedia drop the stream; 25 keeps a response under ~2 MB.
const BATCH = 25;
const DEBUG = new Set((process.env.HAB_DEBUG || '').split(',').filter(Boolean));
mkdirSync(CACHE, { recursive: true });

// ---------- polite cached API ----------
let requests = 0;
let cacheHits = 0;
let last = 0;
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
    let res; let text = ''; let body = null;
    try {
      res = await fetch(`${API}?${qs}`, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
      text = await res.text();
      body = JSON.parse(text);
    } catch (e) {
      console.warn(`Bulbapedia: ${e.message}; retrying in ${5 * (attempt + 1)}s`);
      await sleep(5000 * (attempt + 1));
      continue;
    }
    if (res.ok && body && !body.error) { writeFileSync(file, text); return body; }
    const retry = Number(res.headers.get('retry-after')) || 5 * (attempt + 1);
    console.warn(`Bulbapedia: HTTP ${res.status} ${body?.error?.code || ''}; retrying in ${retry}s`);
    await sleep(retry * 1000);
  }
  throw new Error(`Bulbapedia request failed: ${qs.slice(0, 200)}`);
}

/** Wikitext of each title (redirects followed), 50 titles per request. Missing pages map to null. */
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
  const body = await api({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmlimit: '500', cmnamespace: '0' });
  return (body.query?.categorymembers || []).map(m => m.title);
}

// ---------- wikitext helpers ----------
/** Splits a template body on top-level pipes. */
function splitParams(s) {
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
function named(params) {
  const o = { _: [] };
  for (const p of params) {
    const m = p.match(/^\s*([\w ]+?)\s*=([\s\S]*)$/);
    if (m && !/[{[]/.test(m[1])) o[m[1].trim()] = m[2].trim(); else o._.push(p.trim());
  }
  return o;
}

const REGIONS = /^(kanto|johto|hoenn|sinnoh|unova|kalos|alola|galar|hisui|paldea|kitakami|orre|ransei|fiore|almia|oblivia|kitakami)$/i;
const unknownTemplates = new Map();
const DROP_TEMPLATES = /^(tt\*|sup\/.*|dotw|color2|.*color( dark| light)?|locationcolor\/.*|gameabbrev.*|sup|tt|dream color|masters color|shadow color)$/i;
// Parentheses inside a page title ('South Province (Area One)') are part of the name, not a method note.
const guardParens = t => t.replace(/\(/g, '⟨').replace(/\)/g, '⟩');
const unguard = t => t.replace(/⟨/g, '(').replace(/⟩/g, ')');
/** Expands the templates and links in a location line into plain text. */
function expand(text) {
  let s = text.replace(/<sup>[\s\S]*?<\/sup>/gi, '').replace(/<ref[\s\S]*?(<\/ref>|\/>)/gi, '');
  s = s.replace(/\[\[Route\]\]s?\s*/g, '').replace(/\[\[(File|Image):[^\]]*\]\]/gi, '');
  for (let guard = 0; guard < 50 && s.includes('{{'); guard++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, body) => {
      const [nameRaw, ...rest] = splitParams(body);
      const name = nameRaw.trim();
      const p = rest.map(x => x.trim());
      const lname = name.toLowerCase();
      if (lname === 'rt' || lname === 'rtn') return `${p[1] || ''} Route ${p[0]}`.trim();
      if (lname === 'safari') return `${p[0] || ''} Safari Zone`.trim();
      if (lname === 'tt') return p[0] === '*' ? '' : p[0] || '';
      if (lname === 'pkmn') return p[1] || p[0] || '';
      if (lname === 'g') return p[0] || '';
      if (lname === 'color2') return '';
      if (DROP_TEMPLATES.test(lname)) return '';
      if (lname === 'dl' && p[1] && /^(kanto|johto|hoenn|sinnoh|unova|kalos|alola|galar|hisui|paldea|kitakami|list of .*)$/i.test(p[0])) return p[1];
      if (lname === 'dl' || lname === 'obp' || lname === 'm' || lname === 'p' || lname === 'rf' || lname === 'dwa' || lname === 'pw') return p[0] || '';
      if (/^[a-z]{1,4}$/.test(lname) && p[1] && REGIONS.test(p[0])) return p[1];
      if (/^[a-z]{1,4}$/.test(lname) && p.length >= 1) return p[0];
      if (p.length === 0) return '';
      unknownTemplates.set(name, (unknownTemplates.get(name) || 0) + 1);
      return p[0] || '';
    });
  }
  // A link stands for its target page (the canonical place name), except list/help pages, which stand for their text.
  s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, (_, target, label) => (/^(list of|category:|#)/i.test(target) ? label : guardParens(target.replace(/#.*$/, '').replace(/\/Dens$/, ''))))
    .replace(/\[\[([^\]]*)\]\]/g, (_, t) => guardParens(t.replace(/#.*$/, '')));
  s = s.replace(/<[^>]+>/g, '').replace(/'''?/g, '').replace(/&nbsp;/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- habitats and mapping tables ----------
export const HABITATS = ['Grassland', 'Forest', 'Mountain', 'Cave', 'Desert', 'Polar/Snow', 'Swamp', 'Bamboo', 'Beach',
  'Town/Urban', 'Ruins', 'Lake/River', 'Ocean', 'Underwater', 'Sky', 'Volcano', 'Space/Distortion'];

/** Scarlet/Violet biome codes ({{Catch/div/9|code}}, see Template:Catch/div/9) -> habitat. */
const SV_BIOMES = {
  P: ['Grassland'], Fo: ['Forest'], T: ['Town/Urban'], D: ['Desert'], Mo: ['Mountain'], Sn: ['Polar/Snow'], Sw: ['Swamp'],
  L: ['Lake/River'], Ri: ['Lake/River'], Oc: ['Ocean'], U: ['Cave'], Ro: ['Mountain'], Ca: ['Cave'], Be: ['Beach'],
  Fl: ['Grassland'], Ba: ['Bamboo'], W: ['Desert'], V: ['Volcano'], Mi: ['Cave'], Ol: ['Forest'], Ru: ['Ruins'],
  Cw: ['Cave'], Cs: ['Cave'],
};

/** Exact place names (lowercase, region prefix removed) -> habitats. Checked before KEYWORDS. */
const PLACES = {
  'victory road': ['Cave'], 'seafoam islands': ['Cave', 'Polar/Snow'], 'mt. moon': ['Cave'], 'mt. mortar': ['Cave'],
  'mt. silver': ['Cave', 'Mountain'], 'mt. coronet': ['Cave', 'Mountain'], 'mt. pyre': ['Mountain', 'Ruins'],
  'mt. chimney': ['Volcano'], 'fiery path': ['Volcano', 'Cave'], 'mt. ember': ['Volcano'], 'stark mountain': ['Volcano'],
  'wela volcano park': ['Volcano'], 'reversal mountain': ['Volcano', 'Cave'], 'magma hideout': ['Volcano', 'Cave'],
  'jagged pass': ['Volcano', 'Mountain'], 'route 113': ['Volcano'], 'sky pillar': ['Ruins', 'Sky'],
  'distortion world': ['Space/Distortion'], 'turnback cave': ['Cave', 'Space/Distortion'], 'hall of origin': ['Space/Distortion'],
  'spear pillar': ['Ruins'], 'hallowed tower': ['Ruins'], 'iron island': ['Cave'], 'ravaged path': ['Cave'], 'meteor falls': ['Cave', 'Lake/River'],
  'twist mountain': ['Cave', 'Mountain'], 'giant chasm': ['Cave'], 'unknown dungeon': ['Cave'], 'cerulean cave': ['Cave'],
  'ten carat hill': ['Cave'], 'brooklet hill': ['Lake/River'], 'max lair': ['Cave'], 'pokémon mansion': ['Town/Urban'],
  'power plant': ['Town/Urban'], 'pokémon tower': ['Ruins'], 'lost tower': ['Ruins'], 'old chateau': ['Ruins'],
  'abandoned ship': ['Ocean', 'Ruins'], 'sea mauville': ['Ocean', 'Ruins'], 'burned tower': ['Ruins'], 'bell tower': ['Ruins'],
  'tin tower': ['Ruins'], 'dragonspiral tower': ['Ruins'], 'relic castle': ['Ruins', 'Desert'], 'tanoby ruins': ['Ruins'],
  'route 111': ['Desert'], 'route 228': ['Desert'], 'route 4 (unova)': ['Desert'], 'desert resort': ['Desert'],
  'haina desert': ['Desert'], 'route 216': ['Polar/Snow'], 'route 217': ['Polar/Snow'], 'acuity lakefront': ['Polar/Snow'],
  'snowpoint city': ['Polar/Snow', 'Town/Urban'], 'mount lanakila': ['Polar/Snow', 'Mountain'], 'shoal cave': ['Cave', 'Polar/Snow'],
  'great marsh': ['Swamp'], 'moor of icirrus': ['Swamp'], 'safari zone': ['Grassland'], 'hidden grotto': ['Forest'],
  'grand underground': ['Cave'], 'dragon\'s den': ['Cave', 'Lake/River'], 'whirl islands': ['Cave', 'Ocean'],
  'slowpoke well': ['Cave', 'Lake/River'], 'sprout tower': ['Town/Urban'], 'national park': ['Grassland'],
  'cave of origin': ['Cave'], 'sealed chamber': ['Ruins', 'Underwater'], 'seafloor cavern': ['Cave', 'Underwater'],
  'stony wilderness': ['Mountain'], 'dusty bowl': ['Desert'], 'potbottom desert': ['Desert'], 'lake of outrage': ['Lake/River'],
  'giant\'s cap': ['Mountain'], 'giant\'s seat': ['Grassland'], 'giant\'s mirror': ['Lake/River'], 'axew\'s eye': ['Lake/River'],
  'hammerlocke hills': ['Mountain'], 'bridge field': ['Grassland'], 'rolling fields': ['Grassland'],
  'motostoke riverbank': ['Lake/River'], 'watchtower ruins': ['Ruins'], 'old cemetery': ['Ruins', 'Polar/Snow'],
  'giant\'s bed': ['Polar/Snow', 'Grassland'], 'giant\'s foot': ['Polar/Snow', 'Grassland'], 'snowslide slope': ['Polar/Snow', 'Mountain'],
  'path to the peak': ['Polar/Snow', 'Mountain'], 'crown shrine': ['Polar/Snow', 'Ruins'], 'three-point pass': ['Polar/Snow', 'Mountain'],
  'ballimere lake': ['Lake/River', 'Polar/Snow'], 'lakeside cave': ['Cave', 'Polar/Snow'], 'dyna tree hill': ['Polar/Snow', 'Grassland'],
  'frostpoint field': ['Polar/Snow'], 'slippery slope': ['Polar/Snow', 'Mountain'], 'freezington': ['Polar/Snow', 'Town/Urban'],
  'tunnel to the top': ['Cave', 'Polar/Snow'], 'roaring-sea caves': ['Cave', 'Ocean'], 'frigid sea': ['Ocean', 'Polar/Snow'],
  'brawlers\' cave': ['Cave'], 'courageous cavern': ['Cave'], 'warm-up tunnel': ['Cave'], 'training lowlands': ['Grassland'],
  'fields of honor': ['Grassland'], 'challenge road': ['Grassland'], 'loop lagoon': ['Beach'], 'honeycalm island': ['Beach'],
  'area zero': ['Space/Distortion'], 'ultra space wilds': ['Space/Distortion'], 'ultra wormhole': ['Space/Distortion'],
  'pokémon league': ['Town/Urban'], 'mirage islands': ['Grassland'], 'exeggutor island': ['Beach'], 'southern island': ['Forest'],
  'newmoon island': ['Forest'], 'fullmoon island': ['Forest'], 'navel rock': ['Cave'], 'oreburgh gate': ['Cave'], 'scorched slab': ['Cave'], 'hulbury': ['Town/Urban'],
  'wedgehurst': ['Town/Urban'], 'four island': ['Town/Urban'], 'cabo poco': ['Town/Urban'], 'postwick': ['Town/Urban'],
  'windswept run': ['Grassland'], 'ramanas island': ['Beach'], 'new mauville': ['Town/Urban'], 'mahalo trail': ['Mountain'],
  'zero lab': ['Space/Distortion'], 'coastal biome': ['Beach', 'Ocean'], 'savanna biome': ['Grassland'], 'canyon biome': ['Mountain'],
  'polar biome': ['Polar/Snow'], 'water labyrinth': ['Ocean'], 'tanoby chambers': ['Ruins'], 'turffield': ['Town/Urban'], 'motostoke': ['Town/Urban'],
  'crescent isle': ['Beach'], 'silph co.': ['Town/Urban'], 'quasartico inc.': ['Town/Urban'], 'los platos': ['Town/Urban'],
  'artazon': ['Town/Urban'], 'porto marinada': ['Town/Urban'], 'montenevera': ['Town/Urban'], 'mesagoza': ['Town/Urban'], 'levincia': ['Town/Urban'],
  'cascarrafa': ['Town/Urban'], 'medali': ['Town/Urban'], 'alfornada': ['Town/Urban'], 'zapapico': ['Town/Urban'], 'cortondo': ['Town/Urban'], 'coulant waterway': ['Lake/River'], 'meetup spot': ['Grassland'], 'great crater of paldea': ['Space/Distortion'], 'area zero underdepths': ['Space/Distortion'], 'ramanas park': ['Cave'], 'resolution cave': ['Cave'], 'vast poni canyon': ['Mountain'],
};
/** Keyword rules over a place name, all that match apply. Order doesn't matter. */
const KEYWORDS = [
  [/\b(caves?|caverns?|tunnels?|grotto|mines?|underground|chasm|chamber|well|passage|den|lair)\b/i, 'Cave'],
  [/\b(mt\.?|mount|mountain|mountains|peak|summit|ridge|cliffs?|canyon|gorge|ravine|crag|slope|highlands|spire|plateau|crater|pass|hills?|rocky|quarry|hillside|heights|gauntlet|trail)\b/i, 'Mountain'],
  [/\b(forests?|woods?|grove|jungle|thicket|orchard|weald|heartwood|treetops?|tangle|bush|pantry)\b/i, 'Forest'],
  [/\b(desert|dunes?|wasteland|barrens|badlands|sandsear|sandy)\b/i, 'Desert'],
  [/\b(snow\w*|ice|icy|ice\w+|frost\w*|frozen|glacier|tundra|polar|icelands|snowfield|blizzard)\b/i, 'Polar/Snow'],
  [/\b(swamp|marsh|bog|wetlands?|mire|mirelands|fen|moor)\b/i, 'Swamp'],
  [/\bbamboo\b/i, 'Bamboo'],
  [/\b(hyperspace|mystery zone)\b/i, 'Space/Distortion'],
  [/\b(soaring|sky)\b/i, 'Sky'],
  [/\b(flats|beach|beachfront|coast|coastlands|shore|shoreline|cape|seaside|lagoon|sandbar|dunes)\b/i, 'Beach'],
  [/\b(city|town|village|tower|mansion|building|plant|gym|hotel|lab|laboratory|game corner|sewers?|dump|junkyard|academy|district|wild zone|plaza|sector|boulevard|avenue|street|lumiose|school|labs|storage|institute|académie|dojo|canal|canalside|espace|castle|drawbridge|mauville|hideout|hq|headquarters|factory|ironworks|windworks|megamart|mart|stadium|house|harbor|harbour|port|resort|outskirts|settlement|market|ship|frigate|chateau|complex|apartments?|station|library|museum|hall|co\.|condominiums|frontier|center|inc\.|waterway)\b/i, 'Town/Urban'],
  [/\b(ruins?|shrine|temple|pillar|tomb|sanctuary|cemetery|altar|retreat|monument|sanctum|dreamyard)\b/i, 'Ruins'],
  [/\b(lake|lakes|lakefront|river|riverbank|riverside|pond|spring|springs|falls|waterfall|stream|creek|confluence|waterhead|pool|loch|wellspring|dam)\b/i, 'Lake/River'],
  [/\b(sea|ocean|bay|strait|channel|sound|deep sea|open sea)\b/i, 'Ocean'],
  [/\b(underwater|seafloor|seabed|abyssal)\b/i, 'Underwater'],
  [/\b(volcano|volcanic|magma|lava|caldera|infernal)\b/i, 'Volcano'],
  [/\b(distortion|ultra space|ultra|space-time|wormhole|sky pillar)\b/i, 'Space/Distortion'],
  [/\b(fields?|meadow|plains?|prairie|savanna|ranch|park|garden|gardens|valley|pasture|lowlands|fieldlands|flower|paradise|grassland|steppe|road|path|preserve|safari|wilds|bridge|roaming)\b/i, 'Grassland'],
];
/** Places whose shore/water is the sea (surfing or fishing there -> Ocean). */
const SEA_PLACES = /\b(sea|ocean|bay|beach|coast|coastlands|cape|harbor|harbour|port|island|islands|isle|isles|strait|lagoon|seaside|shore)\b|kanto route (19|20|21)$|johto route (40|41)$|hoenn route (10[5-9]|11[05]|12[2-9]|13[0-4])$|sinnoh route (21[89]|220|223|226|230)$|unova route (17|21)$|kalos route (8|12)$|alola route (7|9|14|15)$|galar route 9$|^(vermilion|cinnabar|olivine|cianwood|lilycove|slateport|mossdeep|pacifidlog|sootopolis|canalave|undella|humilau|shalour|coumarine|ambrette|azure|hau'oli|konikoni|seafolk|hulbury|porto marinada)\b/i;
const CAVE_PLACES = /\b(cave|cavern|tunnel|grotto|mine|underground|chamber|well|victory road|mt\. moon|mt\. mortar|islands)\b/i;
/** Legends: Arceus area headers and other region contexts, used when a place on that line has no habitat itself. */
const CONTEXT = {
  'obsidian fieldlands': ['Grassland'], 'crimson mirelands': ['Swamp'], 'cobalt coastlands': ['Beach'],
  'coronet highlands': ['Mountain'], 'alabaster icelands': ['Polar/Snow'],
};

/** Encounter methods named in a line's trailing parentheses. */
const METHODS = [
  [/\bsurf/i, 'surf'], [/\b(super|good|old) rod|fishing|\brod\b/i, 'fish'], [/\bdive|diving|seaweed|underwater/i, 'dive'],
  [/rock smash/i, 'rocksmash'], [/headbutt/i, 'headbutt'], [/honey/i, 'honey'], [/flying shadow|shadows of flying|flying pokémon's shadow/i, 'sky'],
  [/walking|tall grass|\bgrass\b|horde|swarm|poké radar|dexnav|sos|ambush|dust cloud|shaking|rustling|cave|overworld|wanderer|max raid battle|den/i, 'walk'],
];
const METHOD_HABITATS = { dive: ['Underwater'], headbutt: ['Forest'], honey: ['Forest'], sky: ['Sky'] };

/** Lines or tokens that are not a place the Pokémon lives (counted, not mapped). */
const NOT_WILD = /^(or\b.*|use .* nectar|send a postcard.*|.* via home|#\d+|gift from.*|revive it|one of each form|.*dynamax crystal.*|events? or .*|in-game trade.*|pokémon breeding.*|.*\begg\b.*|reward for.*|revive from.*|wild area news|spare poké ball|unreleased|null|hatch.*|evolution\b.*|evolve\b.*|.*\bdream radar\b.*|reward|prize|only one|trade|in-game trade|traded?.*|event|events|breed.*|breeding.*|evolve.*|evolution|poké transfer|pokémon bank|pokémon home|home|time capsule|unobtainable|tera raid battles?( search)?|union circle|poké portal news|mystery gift|pokémon go|go park|gift|received?.*|transfer.*|pal park|pokéwalker|dream world|poké pelago|island scan|friend safari|pokémon rumble.*|dynamax adventure|max raid battle|massive mass outbreaks?|mass outbreaks?|space-time distortions?|tera raid battle|wonder trade|link trade|global link|mystery dungeon)$/i;
const STORY_LINE = /in-game event pokémon|only one|only two|\bgift\b|\breward\b|game corner|\breceive|fossil|\bstatic\b|starter|first partner|first pokémon|from professor/i;
/** One-off event islands and lairs: a Pokémon met there is a story encounter even when the line doesn't say "Only one". */
const EVENT_PLACES = /navel rock|birth island|faraway island|southern island|newmoon island|fullmoon island|flower paradise|spear pillar|hall of origin|sendoff spring|max lair|ultra space wilds|guardian signs/i;
/** Legends: Z-A is set in one city (its Wild Zones are city blocks) and its DLC in Hyperspace Lumiose, so their rows
 * would make half the Pokédex Town/Urban and Space/Distortion: they count only for species with no other rows. */
const FALLBACK_GAMES = /legends: z-a|mega dimension/i;
const SKIP_GAMES = /^(pal park|pokéwalker|dream world|colosseum|xd|pokémon ranger|masters ex|go|pokémon go|rumble|pokémon pinball)/i;
const SV_GAMES = /scarlet|violet|teal mask|indigo disk|hidden treasure/i;

const SV_PLACE_HABITATS = new Map(); // lowercase location title -> Map(habitat -> rows)
function mapPlace(place, method, context) {
  const p = place.toLowerCase().replace(/^(kanto|johto|hoenn|sinnoh|unova|kalos|alola|galar|hisui|paldea|kitakami) (?=route)/, '$&');
  const bare = p.replace(/\s*\(.*\)$/, '');
  if (method === 'surf' || method === 'fish') return SEA_PLACES.test(p) ? ['Ocean'] : ['Lake/River'];
  if (method === 'rocksmash') return CAVE_PLACES.test(p) || (PLACES[bare] || []).includes('Cave') ? ['Cave'] : ['Mountain'];
  if (METHOD_HABITATS[method]) return METHOD_HABITATS[method];
  if (PLACES[bare]) return PLACES[bare];
  // A Scarlet/Violet place named on a story line: its biome table's main biomes.
  const sv = SV_PLACE_HABITATS.get(p);
  if (sv) { const top = Math.max(...sv.values()); return [...sv].filter(([, n]) => n >= top / 2).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([h]) => h); }
  const regionless = bare.replace(/^(kanto|johto|hoenn|sinnoh|unova|kalos|alola|galar|hisui|paldea|kitakami) /, '');
  if (PLACES[regionless]) return PLACES[regionless];
  const hits = [...new Set(KEYWORDS.filter(([re]) => re.test(regionless)).map(([, h]) => h))];
  if (hits.length) return hits;
  if (/\broute \d+/.test(p)) return ['Grassland'];
  if (context && CONTEXT[context.toLowerCase()]) return CONTEXT[context.toLowerCase()];
  return [];
}

// ---------- species list ----------
const ROOT = new URL('..', import.meta.url);
const ROWS = JSON.parse(readFileSync(new URL('src/engine/data/pokeapiSpecies.json', ROOT), 'utf8')).pokemon; // [slug, pokemonId, dex, types]
const SLUGS = new Set(ROWS.map(r => r[0]));
const BASE_OF_DEX = new Map(ROWS.filter(r => r[1] === r[2]).map(r => [r[2], r[0]]));
const REGIONAL = { alolan: 'alola', galarian: 'galar', hisuian: 'hisui', paldean: 'paldea' };
const BASE_LABELS = /^(kantonian|johtonian|hoennian|sinnohan|unovan|kalosian|alolan|galarian|hisuian|paldean)?\s*(form|forme)$/i;

/** PokéAPI slugs a Bulbapedia form label stands for on a species ('Alolan Form' on vulpix -> ['vulpix-alola'],
 * 'Midday/Midnight Forms' on lycanroc -> both rows). A label with no PokéAPI row of its own counts for the base. */
const formNotes = new Map();
const DEX_OF_BASE = new Map(ROWS.filter(r => r[1] === r[2]).map(r => [r[0], r[2]]));
const ROWS_OF_DEX = new Map();
for (const r of ROWS) ROWS_OF_DEX.set(r[2], [...(ROWS_OF_DEX.get(r[2]) || []), r[0]]);
const stemOf = base => (NAME_OF_DEX.get(DEX_OF_BASE.get(base)) || base).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/♀/g, '-f').replace(/♂/g, '-m').replace(/[.'’:]/g, '').replace(/\s+/g, '-');
function formSlugs(base, rawLabel) {
  if (!rawLabel) return [base];
  const label = expand(rawLabel).replace(/&nbsp;/g, ' ');
  const l = label.toLowerCase().replace(/[’']/g, '');
  if (/gigantamax|^(all|both|regular|standard|colored)\b/.test(l)) return [base];
  const breedAny = l.match(/(combat|blaze|aqua) breed/);
  if (breedAny && SLUGS.has(`${base}-paldea-${breedAny[1]}-breed`)) return [`${base}-paldea-${breedAny[1]}-breed`];
  const region = Object.keys(REGIONAL).find(r => l.startsWith(r));
  if (region) {
    const suffix = REGIONAL[region];
    const cands = [...SLUGS].filter(s => s === `${base}-${suffix}` || s.startsWith(`${base}-${suffix}-`));
    const std = cands.find(s => s === `${base}-${suffix}` || s.endsWith('-standard'));
    if (std) return [std];
    if (cands.length) return [cands[0]];
  }
  if (/^(kantonian|johtonian|hoennian|sinnohan|unovan|kalosian)/.test(l) || BASE_LABELS.test(l)) return [base];
  const rows = ROWS_OF_DEX.get(DEX_OF_BASE.get(base)) || [base];
  if (rows.length < 2) return [base];
  const stem = stemOf(base);
  const words = l.replace(/\b(formes?|forms?|cloaks?|sizes?|variety|flowers?|builds?|styles?|patterns?)\b/g, '').trim();
  const out = new Set();
  for (const part of words.split('/')) {
    const w = part.trim().replace(/\s+/g, '-');
    if (!w) continue;
    const hit = [`${stem}-${w}`, `${stem}-${w.split('-')[0]}`].find(c => SLUGS.has(c)) || (rows.find(r => r === base && base.endsWith(`-${w}`)));
    if (hit) out.add(hit);
    else if (w === stem || base.endsWith(`-${w}`)) out.add(base);
  }
  if (out.size) return [...out];
  const key = `${base}: ${label}`;
  formNotes.set(key, (formNotes.get(key) || 0) + 1);
  return [base];
}

// ---------- run ----------
const dexOfSlug = new Map(ROWS.map(r => [r[0], r[2]]));
const t0 = Date.now();
const ndexText = (await wikitexts(['List of Pokémon by National Pokédex number'])).get('List of Pokémon by National Pokédex number');
const NAME_OF_DEX = new Map();
for (const m of ndexText.matchAll(/\{\{ndex\|(\d{4})\|([^|}]+)/g)) if (!NAME_OF_DEX.has(Number(m[1]))) NAME_OF_DEX.set(Number(m[1]), m[2].trim());
const dexes = [...BASE_OF_DEX.keys()].sort((a, b) => a - b);
const missingNames = dexes.filter(d => !NAME_OF_DEX.has(d));
const titleOf = d => `${NAME_OF_DEX.get(d)} (Pokémon)`;
const speciesPages = await wikitexts(dexes.filter(d => NAME_OF_DEX.has(d)).map(titleOf));

// Per species slug: game -> [{habitats, story, place}]
const hits = new Map(); // slug -> Map(game -> rows[])
const flags = new Map(); // slug -> {wild, story, storyPlaces: Map, preEvo: Set, svWild}
const unmapped = new Map(); // place|method -> {count, games:Set, species:Set}
const noSection = [];
const flagOf = slug => flags.get(slug) || (flags.set(slug, { wildGames: new Set(), wild: false, story: false, storyPlaces: new Map(), storyPlacesFallback: new Map(), preEvo: new Set(), svWild: false }), flags.get(slug));
function addHit(slug, game, habitats, story, place) {
  if (!hits.has(slug)) hits.set(slug, new Map());
  const g = hits.get(slug);
  if (!g.has(game)) g.set(game, []);
  g.get(game).push({ habitats, story, place });
}
function noteUnmapped(place, method, game, slug) {
  const k = `${place}${method ? ` (${method})` : ''}`;
  const u = unmapped.get(k) || { count: 0, games: new Set(), species: new Set() };
  u.count++; u.games.add(game); u.species.add(slug);
  unmapped.set(k, u);
}

function parseLine(base, game, rawLine, isSv, none = false) {
  let line = rawLine;
  let label = null;
  const fm = line.match(/<small>\s*\(\s*'''([^']+?)'''\s*\)\s*<\/small>/i) || line.match(/\(\s*'''([^']*(?:Form|Forme|Breed|Cloak|Style)[^']*)'''\s*\)/i);
  if (fm) { label = fm[1].trim(); line = line.replace(fm[0], ''); }
  for (const slug of formSlugs(base, label)) parseLineFor(slug, game, line, isSv, none, label);
}
function parseLineFor(slug, game, line, isSv, none, label) {
  const flag = flagOf(slug);
  const story = STORY_LINE.test(line) || EVENT_PLACES.test(line);
  const evo = [...line.matchAll(/Evolve\s*(?:\{\{p\|([^}|]+)[^}]*\}\}|\[\[([^\]|]+)\]\])/gi)].map(m => (m[1] || m[2]).trim());
  for (const e of evo) flag.preEvo.add(e);
  let text = expand(line.replace(/<small>[\s\S]*?<\/small>/gi, ''));
  // Trailing / embedded parentheses: methods or notes.
  const methods = new Set();
  text = text.replace(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (_, inner) => {
    for (const [re, m] of METHODS) if (re.test(inner)) methods.add(m);
    return ' ';
  });
  // Legends: Arceus "Area:" headers (not "Evolve Type: Null").
  let context = null;
  const hm = text.match(/^([^:,]+):\s*/);
  if (hm && hm[1].split(' ').length <= 4 && !/^(evolve|evolution|breed|trade)/i.test(hm[1])) {
    context = hm[1].trim(); text = text.slice(hm[0].length);
    if (/transfer|ranger|trade|event/i.test(context)) return;
  }
  if (DEBUG.has(slug)) console.log('DEBUG', slug, game, JSON.stringify({ text, methods: [...methods], context, story, label }));
  const tokens = text.split(/,|\band\b|\s-\s|;/).map(t => unguard(t.replace(/^(the|in|at|on|near|from|inside)\s+/i, '').replace(/\s+(after|before|once|when|upon|while|during)\b.*$/i, '').replace(/\s+/g, ' ').trim())).filter(Boolean);
  if (!tokens.length && context) tokens.push(context);
  for (const tok of tokens) { const e = tok.match(/^(?:evolve|evolution)\s+(.+)$/i); if (e) flag.preEvo.add(e[1].trim()); }
  if (none && !story) return;
  if (isSv && !story) {
    // Places with a biome table were counted from it; the rest (Kitakami's tables are empty) map by name.
    if (tokens.some(t => !NOT_WILD.test(t))) { flag.svWild = true; flag.wildGames.add(game); }
    for (const tok of tokens) {
      if (NOT_WILD.test(tok) || svCovered.has(tok.toLowerCase()) || /^(only|version|requires)\b/i.test(tok) || tok.length > 60) continue;
      const h = mapPlace(tok, null, context);
      if (h.length) addHit(slug, game, h, false, tok); else noteUnmapped(tok, null, game, slug);
    }
    return;
  }
  for (const rawTok of tokens) {
    // Story rows name the place last: "First partner Pokémon from Clavell in Cabo Poco" -> "Cabo Poco".
    const tok = story ? (rawTok.match(/\b(?:in|at|on)\s+(?:the\s+)?([A-Z][^]*)$/)?.[1] || rawTok) : rawTok;
    if (NOT_WILD.test(tok) || /^(only|version|requires|after|before|during|once|via)\b/i.test(tok)) {
      if (/massive mass outbreaks?|mass outbreaks?/i.test(tok) && context) {
        const h = mapPlace(context, null, null);
        if (h.length) { addHit(slug, game, h, false, context); flag.wild = true; }
      }
      continue;
    }
    if (tok.length > 60 || /^\W*$/.test(tok)) continue;
    const ms = methods.size ? [...methods] : [null];
    for (const m of ms) {
      const h = mapPlace(tok, m === 'walk' ? null : m, context);
      if (story) { flag.story = true; const sp = FALLBACK_GAMES.test(game) ? flag.storyPlacesFallback : flag.storyPlaces; sp.set(tok, (sp.get(tok) || 0) + 1); } else { flag.wild = true; flag.wildGames.add(game); }
      if (h.length) addHit(slug, game, h, story, tok);
      else noteUnmapped(tok, m, game, slug);
    }
  }
}

// Scarlet/Violet (+ DLC) location pages: direct biomes.
const svCats = [['Paldea locations', 'Scarlet/Violet'], ['Kitakami locations', 'The Teal Mask'], ['Blueberry Academy locations', 'The Indigo Disk']];
const svLocationsRead = [];
const svUnknownDex = new Set();
for (const [cat, game] of svCats) {
  const titles = await categoryMembers(cat);
  const pages = await wikitexts(titles);
  for (const [title, text] of pages) {
    if (!text || !text.includes('Catch/entry9')) continue;
    svLocationsRead.push(title);
    let biome = null;
    for (const line of text.split('\n')) {
      if (/^={2,}/.test(line)) { biome = null; continue; }
      const dm = line.match(/\{\{Catch\/div\/9\|(\w+)/);
      if (dm) { biome = dm[1]; continue; }
      const em = line.match(/\{\{Catch\/entry9\|(.*)\}\}\s*$/);
      if (!em || !biome) continue;
      const p = named(splitParams(em[1]));
      const dex = Number((p._[0] || '').match(/^(\d+)/)?.[1]);
      const base = BASE_OF_DEX.get(dex);
      if (!base) { svUnknownDex.add(p._[0]); continue; }
      const slug = formSlugs(base, p.form || null)[0];
      const h = [...(SV_BIOMES[biome] || [])];
      if (!h.length) { noteUnmapped(`${title} biome ${biome}`, null, game, slug); continue; }
      if (p.underwater === 'yes') h.push('Underwater');
      if (p.overland === 'yes' && !p.land) h.push('Sky');
      addHit(slug, game, h, false, title);
      const ph = SV_PLACE_HABITATS.get(title.toLowerCase()) || new Map();
      for (const x of h) ph.set(x, (ph.get(x) || 0) + 1);
      SV_PLACE_HABITATS.set(title.toLowerCase(), ph);
      flagOf(slug).wild = true;
      flagOf(slug).wildGames.add(game);
    }
  }
}

const svCovered = new Set(svLocationsRead.map(t => t.toLowerCase()));

for (const d of dexes) {
  const base = BASE_OF_DEX.get(d);
  const text = NAME_OF_DEX.has(d) ? speciesPages.get(titleOf(d)) : null;
  if (!text) { noSection.push(`${base} (${NAME_OF_DEX.has(d) ? 'no page' : 'no Bulbapedia name'})`); flagOf(base); continue; }
  const start = text.search(/=+[^=\n]*Game(?:\}\})?\s*locations\s*=+/i);
  if (start < 0) { noSection.push(`${base} (no Game locations section)`); flagOf(base); continue; }
  let end = text.indexOf('{{Availability/Footer}}', start);
  if (end < 0) end = text.indexOf('\n==', start + 20);
  const section = text.slice(start, end < 0 ? undefined : end);
  flagOf(base);
  // "Pawmot evolves from {{p|Pawmo}}": the pre-evolution, for species with no rows of their own.
  const evoFrom = text.match(/evolves(?:\]\])?\s+from\s+\{\{p\|([^}|]+)/i);
  if (evoFrom) flagOf(base).preEvo.add(evoFrom[1].trim());
  for (const m of section.matchAll(/\{\{Availability\/Entry(\d)(\/None)?\|((?:[^{}]|\{\{(?:[^{}]|\{\{(?:[^{}]|\{\{[^{}]*\}\})*\}\})*\}\})*)\}\}/g)) {
    const none = !!m[2];
    const p = named(splitParams(m[3]));
    const v = [p.v, p.v2].filter(Boolean).join('/');
    if (!v || SKIP_GAMES.test(v) || (p.ex && /japan/i.test(p.ex))) continue;
    const isSv = SV_GAMES.test(v);
    if (none || !p.area) {
      // A /None entry can still name story places ("Only one"): keep them for the story flag.
      for (const l of (p.area || '').split(/<br\s*\/?>/i)) parseLine(base, v, l, isSv, true);
      continue;
    }
    for (const l of p.area.split(/<br\s*\/?>/i)) parseLine(base, v, l, isSv);
  }
}

// ---------- rank ----------
const nameToSlug = new Map([...NAME_OF_DEX].map(([d, n]) => [n.toLowerCase(), BASE_OF_DEX.get(d)]));
function rank(slug, storyOnly) {
  const games = [...(hits.get(slug) || new Map())];
  const main = games.filter(([g, rows]) => !FALLBACK_GAMES.test(g) && rows.some(r => r.story === storyOnly || (!storyOnly && !r.story)));
  return rankGames(main.length ? main : games, storyOnly);
}
function rankGames(games, storyOnly) {
  const score = new Map();
  for (const [, rows] of games) {
    const use = rows.filter(r => r.story === storyOnly || (!storyOnly && !r.story));
    const n = use.reduce((a, r) => a + r.habitats.length, 0);
    for (const r of use) for (const h of r.habitats) score.set(h, (score.get(h) || 0) + 1 / n);
  }
  const sorted = [...score].sort((a, b) => b[1] - a[1] || HABITATS.indexOf(a[0]) - HABITATS.indexOf(b[0]));
  if (!sorted.length) return [];
  const top = sorted[0][1];
  return sorted.filter(([, s]) => s >= top * KEEP_SHARE).slice(0, MAX_KEEP).map(([h]) => h);
}

const species = {};
const report = { noHabitat: [], inherited: [], storyNoPlace: [], formsDropped: [] };
const order = [...flags.keys()].sort((a, b) => (dexOfSlug.get(a) - dexOfSlug.get(b)) || a.localeCompare(b));
for (const slug of order) {
  const f = flags.get(slug);
  const wild = f.wild || f.svWild;
  let habitats = wild ? rank(slug, false) : [];
  let status = wild ? 'wild' : f.story ? 'gift/story-only' : 'unobtainable-in-wild';
  const entry = { habitats, status, source: 'bulbapedia' };
  if (!wild && f.story) {
    habitats = rank(slug, true);
    entry.habitats = habitats;
    const best = [...(f.storyPlaces.size ? f.storyPlaces : f.storyPlacesFallback)].sort((a, b) => b[1] - a[1])[0];
    if (best) entry.story_location = best[0];
  }
  if (!entry.habitats.length && wild && f.svWild && !f.wild) {
    // Wild in Scarlet/Violet per the species page but in no location table we read: report it.
  }
  if (!entry.habitats.length && !wild) {
    for (const pre of f.preEvo) {
      const baseSlug = nameToSlug.get(pre.toLowerCase());
      // A regional form evolves from the same region's form when there is one (golem-alola <- graveler-alola).
      const region = slug.match(/-(alola|galar|hisui|paldea)\b/)?.[1];
      const preSlug = region && species[`${baseSlug}-${region}`]?.habitats.length ? `${baseSlug}-${region}` : baseSlug;
      const preEntry = preSlug && species[preSlug];
      if (preEntry?.habitats.length) { entry.habitats = [...preEntry.habitats]; entry.inherited_from = preSlug; break; }
    }
    if (entry.inherited_from) report.inherited.push(`${slug} <- ${entry.inherited_from}`);
  }
  if (!entry.habitats.length && !DEX_OF_BASE.has(slug) && !/-(alola|galar|hisui|paldea)\b/.test(slug)) { report.formsDropped.push(slug); continue; }
  if (!entry.habitats.length) report.noHabitat.push(`${slug} (${status}${f.preEvo.size ? `; evolves from ${[...f.preEvo].join(', ')}` : ''})`);
  species[slug] = entry;
}

const built = new Date().toISOString().slice(0, 10);
const out = {
  _meta: {
    licence: 'CC BY-NC-SA 2.5 (https://creativecommons.org/licenses/by-nc-sa/2.5/)',
    attribution: 'Encounter locations and habitats derived from Bulbapedia (https://bulbapedia.bulbagarden.net), the community-driven Pokémon encyclopedia. This file is shared under the same licence.',
    source: 'Bulbapedia MediaWiki API: "<Name> (Pokémon)" Game locations sections and Paldea/Kitakami/Blueberry Academy location pages',
    built,
    script: 'scripts/build-habitats.mjs',
    habitats: HABITATS,
  },
  species,
};
writeFileSync(new URL('src/engine/data/habitats.json', ROOT), JSON.stringify(out, null, 0).replace(/\},"/g, '},\n"') + '\n');

// ---------- report ----------
const unmappedRows = [...unmapped].sort((a, b) => b[1].count - a[1].count);
const speciesWithUnmapped = new Set(unmappedRows.flatMap(([, u]) => [...u.species]));
const entries = Object.entries(species);
const withHab = entries.filter(([, e]) => e.habitats.length);
const clean = withHab.filter(([s, e]) => !speciesWithUnmapped.has(s) && !e.inherited_from);
const byStatus = st => entries.filter(([, e]) => e.status === st).length;
const stats = {
  requests, cacheHits, seconds: Math.round((Date.now() - t0) / 1000), entries: entries.length, withHabitats: withHab.length,
  clean: clean.length, inherited: report.inherited.length, noHabitat: report.noHabitat.length, partlyUnmapped: [...speciesWithUnmapped].filter(s => species[s]?.habitats.length).length,
  wild: byStatus('wild'), story: byStatus('gift/story-only'), unobtainable: byStatus('unobtainable-in-wild'),
  unmappedPlaces: unmappedRows.length, unmappedRows: unmappedRows.reduce((a, [, u]) => a + u.count, 0), svLocations: svLocationsRead.length,
};
const md = [
  '# Habitat import report',
  '',
  `Generated by \`scripts/build-habitats.mjs\` on ${built} from Bulbapedia (CC BY-NC-SA 2.5). Rows below were not mapped to a`,
  'habitat and were NOT guessed: hand-fix them by adding the place to `PLACES` / `KEYWORDS` in the script (then re-run; the',
  'cache makes re-runs free) or by editing the species entry in `src/engine/data/habitats.json`.',
  '',
  '## Coverage',
  '',
  `- Entries: ${stats.entries} (species plus regional forms Bulbapedia lists separately).`,
  `- With at least one habitat: ${stats.withHabitats}. Mapped cleanly (no unmapped row, not inherited): ${stats.clean}.`,
  `- Have habitats but also some unmapped rows (listed below): ${stats.partlyUnmapped}.`,
  `- Habitats inherited from the pre-evolution (no own wild/story rows): ${stats.inherited}.`,
  `- **No habitat at all (must hand-fix): ${stats.noHabitat}.**`,
  `- Status: wild ${stats.wild}, gift/story-only ${stats.story}, unobtainable-in-wild ${stats.unobtainable}.`,
  `- Unmapped place rows: ${stats.unmappedRows} rows over ${stats.unmappedPlaces} distinct place/method pairs.`,
  `- Scarlet/Violet location pages with biome tables: ${stats.svLocations}.`,
  `- Run: ${stats.requests} API requests, ${stats.cacheHits} cache hits, ${stats.seconds}s.`,
  '',
  '## Species with no habitat (hand-fix)',
  '',
  ...(report.noHabitat.length ? report.noHabitat.map(s => `- ${s}`) : ['- none']),
  '',
  '## Pages missing or without a Game locations section',
  '',
  ...(noSection.length ? noSection.map(s => `- ${s}`) : ['- none']),
  ...(missingNames.length ? [`- dex numbers without a Bulbapedia name: ${missingNames.join(', ')}`] : []),
  '',
  '## Unmapped places (most frequent first)',
  '',
  '| Place (method) | Rows | Games | Species (first 6) |',
  '|---|---|---|---|',
  ...unmappedRows.map(([k, u]) => `| ${k.replace(/\|/g, '/')} | ${u.count} | ${[...u.games].slice(0, 4).join('; ')}${u.games.size > 4 ? '; …' : ''} | ${[...u.species].slice(0, 6).join(', ')}${u.species.size > 6 ? ', …' : ''} |`),
  '',
  '## Form labels attributed to the base species',
  '',
  'Bulbapedia names these forms, but they have no separate PokéAPI species row (or none matched), so their rows count for',
  'the base species. Check the regional-native games where a label was missing.',
  '',
  ...([...formNotes].length ? [...formNotes].sort().map(([k, n]) => `- ${k} (${n})`) : ['- none']),
  '',
  '## Form entries dropped (no rows of their own; habitatsOf falls back to the base species)',
  '',
  ...(report.formsDropped.length ? [report.formsDropped.join(', ')] : ['- none']),
  '',
  '## Habitats inherited from the pre-evolution',
  '',
  ...(report.inherited.length ? [report.inherited.join(', ')] : ['- none']),
  '',
  '## Parser notes',
  '',
  `- Templates expanded by their first parameter without a specific rule: ${[...unknownTemplates].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} (${c})`).join(', ') || 'none'}.`,
  `- Scarlet/Violet rows with an unknown dex number: ${[...svUnknownDex].join(', ') || 'none'}.`,
  '',
];
writeFileSync(new URL('DOCS/encounters/habitat-import-report.md', ROOT), md.join('\n'));
console.log(JSON.stringify(stats));
