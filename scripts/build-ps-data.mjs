// Builds src/engine/data/psMoves.json from Pokémon Showdown's data/moves.ts, psAbilities.json (the ability
// flags the engine reads, e.g. breakable for Mold Breaker) from data/abilities.ts, and psItems.json (Fling data,
// isBerry) from data/items.ts (DOCS/SHOWDOWN_REFERENCE.md).
// Only the mechanics fields the engine reads are kept; PS handler functions can't be serialised and are dropped.
// Usage: npm run build:ps-data [-- /path/to/pokemon-showdown]   (default ~/Projects/reference/pokemon-showdown)
// Node 22.6+ strips the TypeScript types of moves.ts on import, so no build step or dependency is needed.
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const psRoot = process.argv[2] || join(homedir(), 'Projects/reference/pokemon-showdown');
const { Moves } = await import(pathToFileURL(join(psRoot, 'data/moves.ts')).href);
const { Abilities } = await import(pathToFileURL(join(psRoot, 'data/abilities.ts')).href);
const { Items } = await import(pathToFileURL(join(psRoot, 'data/items.ts')).href);

// PS isNonstandard values that aren't real Gen 9 / past-gen moves. 'Past' moves are kept.
const SKIP = new Set(['CAP', 'LGPE', 'Custom', 'Future', 'Unobtainable', 'Gigantamax']);
/** PS toID. */
const toId = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** A secondary / self effect without its functions: chance, status, volatileStatus, boosts, self. */
function effect(e) {
  if (!e || typeof e !== 'object') return undefined;
  const out = {};
  for (const k of ['chance', 'status', 'volatileStatus', 'boosts']) if (e[k] !== undefined) out[k] = e[k];
  if (e.self) out.self = effect(e.self);
  return Object.keys(out).length ? out : undefined;
}

const out = {};
for (const [id, m] of Object.entries(Moves)) {
  if (SKIP.has(m.isNonstandard) || m.isZ || m.isMax) continue;
  const e = {};
  // Name, type, category, power and accuracy too, for moves a Pokémon doesn't know (Metronome / Copycat calls); the
  // app otherwise takes these from PokéAPI
  e.name = m.name;
  e.type = m.type;
  e.category = m.category;
  if (m.basePower) e.basePower = m.basePower;
  if (typeof m.accuracy === 'number') e.accuracyValue = m.accuracy;
  e.pp = m.pp;
  if (m.priority) e.priority = m.priority;
  e.flags = Object.keys(m.flags || {}).filter(f => m.flags[f]);
  if (m.critRatio) e.critRatio = m.critRatio;
  if (m.willCrit) e.willCrit = true;
  if (m.multihit) e.multihit = m.multihit;
  if (m.recoil) e.recoil = m.recoil;
  if (m.drain) e.drain = m.drain;
  if (m.heal) e.heal = m.heal;
  if (m.hasCrashDamage) e.hasCrashDamage = true;
  if (m.struggleRecoil) e.struggleRecoil = true;
  e.target = m.target;
  if (m.status) e.status = m.status;
  if (m.volatileStatus) e.volatileStatus = m.volatileStatus;
  if (m.boosts) e.boosts = m.boosts;
  const self = effect(m.self);
  if (self) e.self = self;
  if (m.selfBoost?.boosts) e.selfBoost = { boosts: m.selfBoost.boosts };
  // PS dex-moves.ts turns `secondary` into a one-element `secondaries`
  const secondaries = (m.secondaries || (m.secondary ? [m.secondary] : [])).map(effect).filter(Boolean);
  if (secondaries.length) e.secondaries = secondaries;
  // A secondary that is only a function (Tri Attack, Spirit Shackle...) still makes the move a Sheer Force move
  if (m.secondary || m.secondaries) e.hasSecondary = true;
  // `false` matters too: a status move that still checks type immunity (thunderwave; sim/battle-actions.ts hitStepTypeImmunity)
  if (m.ignoreImmunity !== undefined) e.ignoreImmunity = m.ignoreImmunity;
  if (m.breaksProtect) e.breaksProtect = true;
  if (m.thawsTarget) e.thawsTarget = true;
  if (m.ohko) e.ohko = m.ohko;
  // Never-miss moves and evasion-ignoring moves (PS sim/battle-actions.ts hitStepAccuracy: accuracy true, ignoreEvasion)
  if (m.accuracy === true) e.accuracy = true;
  if (m.ignoreEvasion) e.ignoreEvasion = true;
  // Field effects the move sets (PS sim/battle-actions.ts moveHit: field.setWeather / setTerrain / addPseudoWeather)
  // and the side condition (hazards, Tailwind, screens: side.addSideCondition)
  for (const k of ['weather', 'terrain', 'pseudoWeather', 'sideCondition']) if (m[k]) e[k] = m[k];
  // Usable while asleep (PS slp.onBeforeMove: move.sleepUsable); Protect-style moves (stall counter)
  if (m.sleepUsable) e.sleepUsable = true;
  if (m.stallingMove) e.stallingMove = true;
  if (m.isNonstandard) e.isNonstandard = m.isNonstandard;
  out[id] = e;
}

const dest = join(dirname(fileURLToPath(import.meta.url)), '../src/engine/data/psMoves.json');
writeFileSync(dest, JSON.stringify(out) + '\n');
console.log(`psMoves.json: ${Object.keys(out).length} moves, ${JSON.stringify(out).length} bytes`);

// PS ability flags.breakable: the abilities Mold Breaker / Teravolt / Turboblaze ignore (sim/battle.ts suppressingAbility,
// sim/pokemon.ts ignoringAbility). Sorted PS ids.
const breakable = Object.entries(Abilities)
  .filter(([, a]) => !SKIP.has(a.isNonstandard) && a.flags?.breakable)
  .map(([id]) => id)
  .sort();
const abilitiesDest = join(dirname(fileURLToPath(import.meta.url)), '../src/engine/data/psAbilities.json');
writeFileSync(abilitiesDest, JSON.stringify({ breakable }, null, 1) + '\n');
console.log(`psAbilities.json: ${breakable.length} breakable abilities`);

// PS item data the engine reads: fling (basePower, status / volatileStatus; `effect` = a handler we don't serialise)
// and isBerry (Belch, Fling, Bug Bite). Items without either are left out.
const items = {};
for (const [id, it] of Object.entries(Items)) {
  if (SKIP.has(it.isNonstandard)) continue;
  const e = {};
  // sim/dex-items.ts Item constructor: Berries 10, Plates 90, Drives 70, Mega Stones 80, Memories 50
  const fling = it.isBerry ? { basePower: 10 } : id.endsWith('plate') ? { basePower: 90 } : it.onDrive ? { basePower: 70 }
    : it.megaStone ? { basePower: 80 } : it.onMemory ? { basePower: 50 } : it.fling;
  if (fling) it.fling = fling;
  if (it.fling) {
    e.fling = { basePower: it.fling.basePower };
    for (const k of ['status', 'volatileStatus']) if (it.fling[k]) e.fling[k] = it.fling[k];
    if (it.fling.effect) e.fling.effect = true;
  }
  if (it.isBerry) e.isBerry = true;
  // Mega Stones: base species -> Mega form (PS sim/battle-actions.ts canMegaEvo reads item.megaStone)
  if (it.megaStone) e.megaStone = Object.fromEntries(Object.entries(it.megaStone).map(([from, to]) => [toId(from), toId(to)]));
  // PS onTakeItem: `false` = nobody can take it (Ultranecrozium Z); a handler = not from its own species (Mega Stones,
  // Primal Orbs, masks, plates...: `!item.megaStone?.[source.baseSpecies.baseSpecies]`, itemUser)
  if (it.onTakeItem === false) e.takeLocked = 'always';
  else if (typeof it.onTakeItem === 'function') e.takeLocked = (it.itemUser || Object.keys(it.megaStone || {})).map(toId);
  if (it.isPrimalOrb) e.isPrimalOrb = true;
  if (Object.keys(e).length) items[id] = e;
}
const itemsDest = join(dirname(fileURLToPath(import.meta.url)), '../src/engine/data/psItems.json');
writeFileSync(itemsDest, JSON.stringify(items) + '\n');
console.log(`psItems.json: ${Object.keys(items).length} items`);

// PS data/pokedex.ts: every species' weight (weightkg), and the full data of the battle-only forms the special transformations move into
// (Mega Evolution, Primal Reversion, Ultra Burst, Ogerpon / Terapagos Terastallization) plus Ogerpon's mask forms.
const { Pokedex } = await import(pathToFileURL(join(psRoot, 'data/pokedex.ts')).href);
const { FormatsData } = await import(pathToFileURL(join(psRoot, 'data/formats-data.ts')).href);
// PS sim/dex-species.ts: species.nfe = an evolution that isn't nonstandard, shares the species' nonstandard tag, or is
// Unobtainable (Hisuian evolutions). Eviolite reads it (items.ts eviolite onModifyDef / onModifySpD: baseSpecies.nfe).
const nonstandard = id => FormatsData[id]?.isNonstandard;
const nfe = Object.entries(Pokedex).filter(([id, s]) => s.num > 0 && (s.evos || []).some(e => {
  const evo = toId(e);
  return evo in Pokedex && (!nonstandard(evo) || nonstandard(evo) === nonstandard(id) || nonstandard(evo) === 'Unobtainable');
})).map(([id]) => id).sort();
const STAT = { hp: 'hp', atk: 'attack', def: 'defense', spa: 'special-attack', spd: 'special-defense', spe: 'speed' };
const weights = {};
const forms = {};
const formData = s => ({
  name: s.name,
  base: toId(s.baseSpecies || s.name),
  types: s.types.map(t => t.toLowerCase()),
  base_stats: Object.fromEntries(Object.entries(s.baseStats).map(([k, v]) => [STAT[k], v])),
  ability: s.abilities[0],
  weight: s.weightkg,
});
// battle-only forms the engine switches into (Complete: Power Construct's Zygarde-Complete, its HP for updateMaxHp)
for (const [id, s] of Object.entries(Pokedex)) {
  if (s.isNonstandard === 'CAP' || s.num <= 0) continue;
  weights[id] = s.weightkg;
  if (SKIP.has(s.isNonstandard)) continue;
  // Z-A's Curly-Mega / Original-Mega / M-Mega formes end in -Mega
  if (/(^|-)(Mega|Primal)\b/.test(s.forme || '') || ['Ultra', 'Terastal', 'Stellar', 'Crowned', 'Complete'].includes(s.forme) || s.baseSpecies === 'Ogerpon') forms[id] = formData(s);
}
// Transformations (see src/engine/transformations.ts). kind mega: one per trainer per battle, needs a Key Stone;
// primal: automatic on switch-in (PS redorb / blueorb onSwitchIn); signature: the species' own once-per-battle toggle.
const transformations = [];
for (const [id, it] of Object.entries(Items)) {
  if (SKIP.has(it.isNonstandard)) continue;
  for (const [from, to] of Object.entries(it.megaStone || {})) transformations.push({ kind: 'mega', label: 'Mega Evolve', species: toId(from), item: id, into: toId(to) });
  if (it.isPrimalOrb) for (const user of it.itemUser) transformations.push({ kind: 'primal', label: 'Primal Reversion', species: toId(user), item: id, into: toId(user + 'primal') });
}
// PS canMegaEvo: Mega Rayquaza needs Dragon Ascent and no stone (its altForme's requiredMove)
for (const [id, s] of Object.entries(Pokedex)) {
  if (/^Mega/.test(s.forme || '') && s.requiredMove && !SKIP.has(s.isNonstandard)) transformations.push({ kind: 'mega', label: 'Mega Evolve', species: toId(s.baseSpecies), move: toId(s.requiredMove), into: id });
}
// Zacian / Zamazenta holding their Rusted Sword / Shield are the Crowned form from the start (PS pokedex.ts
// requiredItem + battleOnly; sim/battle.ts / team-validator.ts: the set's Iron Head becomes Behemoth Blade / Bash)
for (const [id, s] of Object.entries(Pokedex)) {
  if (s.forme !== 'Crowned' || !s.requiredItem) continue;
  transformations.push({ kind: 'item', label: 'Crowned', species: toId(s.battleOnly), item: toId(s.requiredItem), into: id,
    moves: { ironhead: { zaciancrowned: 'behemothblade', zamazentacrowned: 'behemothbash' }[id] } });
}
// PS canUltraBurst: Dusk Mane / Dawn Wings Necrozma holding Ultranecrozium Z
for (const from of ['necrozmaduskmane', 'necrozmadawnwings']) transformations.push({ kind: 'signature', label: 'Ultra Burst', species: from, item: 'ultranecroziumz', into: 'necrozmaultra' });
// PS terastallize: Ogerpon -> its mask's Tera form (`species.battleOnly || species.id` + 'tera', 'ogerpon' -> 'ogerpontealtera');
// Terapagos-Terastal -> Terapagos-Stellar. Tera Shift (Terapagos -> Terastal) is the ability's own switch-in rule.
// The Tera type is the species' requiredTeraType (Ogerpon: its mask's type; Terapagos: Stellar)
for (const mask of ['', 'wellspring', 'hearthflame', 'cornerstone']) {
  const from = 'ogerpon' + mask;
  transformations.push({ kind: 'signature', label: 'Terastallize', species: from, ...(mask ? { item: mask + 'mask' } : {}), into: 'ogerpon' + (mask || 'teal') + 'tera', tera_type: Pokedex[from].requiredTeraType.toLowerCase() });
}
transformations.push({ kind: 'signature', label: 'Terastallize', species: 'terapagosterastal', into: 'terapagosstellar', tera_type: Pokedex.terapagosstellar.requiredTeraType.toLowerCase() });
// PS data/pokedex.ts tags ('Ultra Beast', 'Mythical', 'Restricted Legendary', 'Sub-Legendary', 'Paradox'): tag id ->
// species ids, every form included. Poké Ball conditions read them (check_species_tag: the Beast Ball).
const tags = {};
for (const [id, s] of Object.entries(Pokedex)) {
  if (s.isNonstandard === 'CAP' || s.num <= 0) continue;
  for (const tag of s.tags || []) (tags[toId(tag)] ||= []).push(id);
}
const pokedexDest = join(dirname(fileURLToPath(import.meta.url)), '../src/engine/data/psPokedex.json');
writeFileSync(pokedexDest, JSON.stringify({ weights, forms, transformations, nfe, tags }) + '\n');
console.log(`psPokedex.json: ${Object.keys(weights).length} weights, ${Object.keys(forms).length} forms, ${transformations.length} transformations, ${nfe.length} nfe, ${Object.keys(tags).length} tags`);
