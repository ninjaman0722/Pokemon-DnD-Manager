// Lists the standard Gen 9 Pokémon Showdown moves whose PS entry has handler code (onX / *Callback functions, on the
// move, its secondaries, `self` or its `condition`) or misc mechanics flags, that the engine still doesn't handle:
// no non-empty MoveMechanics entry, no mention of the move in engine code, and not covered generically (a condition
// that is a status / side condition / field effect the engine already models, a misc flag the engine reads).
// Groups them by mechanic (from the handler source) and sorts by how many species learn them (PS learnsets.ts), as a
// stand-in for "most used". Usage: node scripts/list-unhandled-moves.mjs [path to the PS clone]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const psRoot = process.argv[2] || join(homedir(), 'Projects/reference/pokemon-showdown');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { Moves } = await import(pathToFileURL(join(psRoot, 'data/moves.ts')).href);
const { Learnsets } = await import(pathToFileURL(join(psRoot, 'data/learnsets.ts')).href);
const slug = name => name.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// MoveMechanics ids with at least one action (empty stubs don't count)
const mm = readFileSync(join(root, 'src/engine/data/MoveMechanics.ts'), 'utf8');
const handled = new Set();
const keys = [...mm.matchAll(/^ {2}"([a-z0-9-]+)": /gm)];
keys.forEach((k, i) => {
  const body = mm.slice(k.index, keys[i + 1]?.index ?? mm.length);
  // a non-empty actions list anywhere in the entry (a stub's `"conditions": []` used to hide its empty actions)
  // (an entry built by a helper, `"brick-break": screenBreak`, counts as handled)
  if (!/^ {2}"[a-z0-9-]+": \[/.test(body) || /"actions":\s*\[\s*[^\s\]]/.test(body)) handled.add(k[1]);
});
// Engine code that names a move (by slug, PS id or display name), outside the data tables and tests
const engineText = [];
const walk = dir => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) { if (f !== '__tests__') walk(p); } else if (/\.tsx?$/.test(f) && !/MoveMechanics\.ts$/.test(p)) engineText.push(readFileSync(p, 'utf8')); } };
walk(join(root, 'src/engine'));
const engine = engineText.join('\n');
const named = (id, m) => [`'${slug(m.name)}'`, `"${slug(m.name)}"`, `'${id}'`, `"${id}"`].some(s => engine.includes(s));
// Conditions the engine models as statuses / side conditions / field effects (data/statuses.ts, data/fields.ts)
const tables = ['statuses.ts', 'fields.ts'].map(f => readFileSync(join(root, 'src/engine/data', f), 'utf8').toLowerCase()).join('\n');
const modelled = (m) => !!(m.weather || m.terrain || m.pseudoWeather) || [m.volatileStatus, m.sideCondition, m.pseudoWeather, m.weather, m.terrain, m.slotCondition, m.self?.volatileStatus]
  .filter(Boolean).some(c => tables.includes(`"${c.toLowerCase()}"`) || tables.includes(`"${slug(m.name).replace(/-/g, ' ')}"`));
// PS mechanics flags the engine reads from psMoves.json
const READ_FLAGS = ['thawsTarget', 'sleepUsable', 'ignoreEvasion', 'breaksProtect', 'ohko', 'stallingMove'].filter(f => engine.includes(f));
const MISC_FLAGS = ['thawsTarget', 'sleepUsable', 'ignoreAbility', 'ignoreImmunity', 'smartTarget', 'ignoreDefensive', 'ignoreNegativeOffensive', 'ignorePositiveDefensive', 'tracksTarget', 'isFutureMove', 'selfdestruct', 'stealsBoosts', 'mindBlownRecoil', 'hasSheerForce'];

const fns = (o, prefix = '') => Object.entries(o || {}).filter(([k, v]) => typeof v === 'function' && /^on|Callback$/.test(k)).map(([k, v]) => [prefix + k, v.toString()]);
const learners = id => Object.values(Learnsets).filter(l => l.learnset?.[id]).length;
const GROUPS = [
  ['Turn order / queue (Quash, After You, Upper Hand, Sucker Punch, Focus Punch, Beak Blast)', /queue|willMove|willAct|activeMove\.priority|beakblast|focuspunch/],
  ['Item manipulation (steal, burn, eat, recycle)', /Item\(|\.item\b|lastItem|eatItem|takeItem|setItem/],
  ['Ability manipulation', /setAbility|getAbility\(\)\.flags|ability:/],
  ['Type manipulation', /setType|addType|getTypes/],
  ['Healing / HP manipulation', /\.heal\(|sethp|maxhp|getHealPercent|\.hp\s*[-+*/]|painsplit/i],
  ['Cures (status removal, team cure)', /cureStatus|clearStatus/],
  ['Stat stage / stat manipulation', /boost|Boost|storedStats|getStat\(/],
  ['Damage / power tweaks (effectiveness, OHKO-ish, fixed damage)', /onEffectiveness|damage|chainModify|basePower/],
  ['Move-calling / copying (Mimic, Sketch, Last Resort, Conversion 2)', /moveSlots|lastMove|getMove|useMove/],
  ['Volatile / side conditions not modelled yet', /addVolatile|addSideCondition|addSlotCondition|volatiles\[/],
  ['Fail checks (onTry / onTryHit)', /return false|return null|this\.NOT_FAIL/],
];

const rows = [];
for (const [id, m] of Object.entries(Moves)) {
  if (m.isNonstandard || m.isZ || m.isMax) continue;
  const handlers = [...fns(m), ...fns(m.self, 'self.'), ...(m.secondaries || (m.secondary ? [m.secondary] : [])).flatMap(s => fns(s, 'secondary.')), ...fns(m.condition, 'condition.')];
  const flags = MISC_FLAGS.filter(f => m[f] && !READ_FLAGS.includes(f));
  if (!handlers.length && !flags.length) continue;
  if (handled.has(slug(m.name)) || named(id, m)) continue;
  // crash damage (High Jump Kick, Supercell Slam: onMoveFail) is read generically from psMoves.json hasCrashDamage
  if (m.hasCrashDamage && handlers.every(([k]) => k === 'onMoveFail') && !flags.length) continue;
  // only condition handlers, for a condition the engine models -> covered generically
  if (!flags.length && handlers.every(([k]) => k.startsWith('condition.')) && modelled(m)) continue;
  const source = handlers.filter(([k]) => !k.startsWith('condition.') || !modelled(m)).map(([, s]) => s).join('\n');
  const group = handlers.some(([k]) => k.startsWith('secondary.') || k.startsWith('self.onHit')) ? 'Special secondaries (custom onHit)'
    : !handlers.length ? 'Misc flags (thaws target, sleep-usable, ignores immunity / ability)'
    : (GROUPS.find(([, re]) => re.test(source)) || ['Other'])[0];
  rows.push({ id, name: m.name, group, learners: learners(id), handlers: handlers.map(([k]) => k).concat(flags).join(' ') });
}
const byGroup = {};
for (const r of rows) (byGroup[r.group] = byGroup[r.group] || []).push(r);
const ordered = Object.entries(byGroup).map(([g, list]) => [g, list.sort((a, b) => b.learners - a.learners)])
  .sort((a, b) => b[1].reduce((s, r) => s + r.learners, 0) - a[1].reduce((s, r) => s + r.learners, 0));
console.log(`${rows.length} standard Gen 9 moves with PS handlers and no engine handling`);
for (const [g, list] of ordered) {
  console.log(`\n${g} (${list.length}): ${list.map(r => `${r.name} [${r.learners}]`).join(', ')}`);
  if (process.env.VERBOSE) for (const r of list) console.log(`  ${r.id}: ${r.handlers}`);
}
