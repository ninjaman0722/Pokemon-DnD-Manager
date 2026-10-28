// Small shared helpers for the rule engine and the turn pipeline. They import only data, so anything can use them.
import { WeatherMechanics } from '../data/fields';
import { StatusMechanics, StatusDurations, CustomStatusDurations, CustomStatusKinds, CustomStatusDisplay, type StatusDuration, type StatusDisplay } from '../data/statuses';
import type { Rule } from './ruleBasics';
import moveGroups from '../data/moveGroups.json';
import { getPsMove, type PsMove } from '../psMoves';
import { displayName, isHomebrewId } from '../../utils/slug';

/** An id as the battle log shows it: a homebrew entry's name ('hb-…' -> "Bleeding"), else the id with spaces. */
export const logName = (id: unknown): string => (isHomebrewId(id) ? displayName(String(id)) : String(id ?? '').replace(/-/g, ' '));

export const STAT_STAGE_KEYS = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];

/** 'Sp. Atk', 'special_attack', 'spatk', 'Atk' ... -> 'special-attack', 'attack' ... */
export function normalizeStatKey(stat: string): string {
  const sk = String(stat || '').toLowerCase().trim().replace(/[\s_.]+/g, '-').replace(/-+/g, '-');
  if (['sp-atk', 'spatk', 'special-attack', 'special-atk', 'sp-attack'].includes(sk)) return 'special-attack';
  if (['sp-def', 'spdef', 'special-defense', 'special-def', 'sp-defense'].includes(sk)) return 'special-defense';
  if (sk === 'atk') return 'attack';
  if (sk === 'def') return 'defense';
  if (sk === 'spe') return 'speed';
  return sk;
}

// Stored stat_stages may use an older key spelling; read and write whichever one is present.
const LEGACY_STAGE_KEYS: Record<string, string[]> = {
  'special-attack': ['special-attack', 'special_attack', 'sp-atk', 'sp. atk'],
  'special-defense': ['special-defense', 'special_defense', 'sp-def', 'sp. def'],
  attack: ['attack', 'atk'],
  defense: ['defense', 'def'],
  speed: ['speed', 'spe']
};

/**
 * Stat stages under the engine's keys only ('Attack' / 'Sp. Atk' / 'spe' -> 'attack' / 'special-attack' / 'speed'),
 * so a stage set by hand under a label reaches the engine (Speed order, damage, accuracy) and the engine's own
 * changes land on the same key instead of beside it. Two spellings of one stat: the engine key's value wins.
 */
export function normalizeStatStages(stages: Record<string, unknown> | undefined | null): Record<string, number> {
  const out: Record<string, number> = {};
  const entries = Object.entries(stages || {});
  // engine keys last, so they win over a label spelling of the same stat
  entries.sort(([a], [b]) => Number(normalizeStatKey(a) === a) - Number(normalizeStatKey(b) === b));
  for (const [k, v] of entries) {
    const n = Number(v);
    if (Number.isFinite(n)) out[normalizeStatKey(k)] = Math.max(-6, Math.min(6, n));
  }
  return out;
}

export function getStatStageValue(stages: Record<string, number> | undefined, statKey: string): number {
  if (!stages) return 0;
  const key = normalizeStatKey(statKey);
  const found = (LEGACY_STAGE_KEYS[key] || [key]).find(k => stages[k] !== undefined);
  return found ? stages[found] || 0 : 0;
}

export function setStatStageValue(stages: Record<string, number>, statKey: string, newStage: number): void {
  const key = normalizeStatKey(statKey);
  const found = (LEGACY_STAGE_KEYS[key] || [key]).find(k => stages[k] !== undefined);
  stages[found || key] = newStage;
}

/**
 * Every spelling of a status condition -> one id, the PS condition id where PS has one (data/conditions.ts brn, par,
 * slp, frz, psn, tox, confusion; data/moves.ts attract, disable, taunt...). The one place status names are compared:
 * stored statuses ('Burned', 'burn'), rule parameters ('Poison', 'attract') and immunities all go through statusId.
 */
const STATUS_IDS: Record<string, string> = {
  burn: 'brn', burned: 'brn', brn: 'brn',
  freeze: 'frz', frozen: 'frz', frz: 'frz',
  paralysis: 'par', paralyzed: 'par', paralyze: 'par', par: 'par',
  sleep: 'slp', asleep: 'slp', slp: 'slp',
  poison: 'psn', poisoned: 'psn', psn: 'psn',
  'badly poisoned': 'tox', 'bad poison': 'tox', 'badly poison': 'tox', toxic: 'tox', tox: 'tox',
  confusion: 'confusion', confused: 'confusion',
  attract: 'attract', infatuated: 'attract', infatuation: 'attract',
  disable: 'disable', disabled: 'disable',
  taunt: 'taunt', taunted: 'taunt',
  flinch: 'flinch', flinched: 'flinch',
  encore: 'encore', encored: 'encore',
  torment: 'torment', tormented: 'torment',
  'heal block': 'healblock', healblock: 'healblock',
  'leech seed': 'leechseed', leechseed: 'leechseed', seeded: 'leechseed',
  'partially trapped': 'partiallytrapped', partiallytrapped: 'partiallytrapped', bound: 'partiallytrapped',
  'quark drive': 'quarkdrive', quarkdrive: 'quarkdrive',
  'gastro acid': 'gastroacid', gastroacid: 'gastroacid',
  'magic coat': 'magiccoat', magiccoat: 'magiccoat',
  'perish song': 'perishsong', perishsong: 'perishsong',
  'smack down': 'smackdown', smackdown: 'smackdown',
  'aqua ring': 'aquaring', aquaring: 'aquaring', ingrain: 'ingrain',
  'destiny bond': 'destinybond', destinybond: 'destinybond', 'helping hand': 'helpinghand', helpinghand: 'helpinghand',
  'magnet rise': 'magnetrise', magnetrise: 'magnetrise',
  'defense curl': 'defensecurl', defensecurl: 'defensecurl', minimize: 'minimize', minimized: 'minimize',
  'glaive rush': 'glaiverush', glaiverush: 'glaiverush', 'follow me': 'followme', followme: 'followme',
  'rage powder': 'ragepowder', ragepowder: 'ragepowder', imprison: 'imprison', 'locked move': 'lockedmove', lockedmove: 'lockedmove',
  'double shock': 'doubleshock', doubleshock: 'doubleshock', 'burn up': 'burnup', burnup: 'burnup',
  'salt cure': 'saltcure', saltcure: 'saltcure', 'syrup bomb': 'syrupbomb', syrupbomb: 'syrupbomb',
  'throat chop': 'throatchop', throatchop: 'throatchop', 'beak blast': 'beakblast', beakblast: 'beakblast',
  'lock on': 'lockon', lockon: 'lockon', charge: 'charge', charged: 'charge', 'tar shot': 'tarshot', tarshot: 'tarshot',
  nightmare: 'nightmare', uproar: 'uproar', 'ally switch': 'allyswitch', allyswitch: 'allyswitch'
};

export const statusId = (s: unknown): string => {
  const key = String(s ?? '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Protect and its variants ('Spiky Shield Protected'...) share PS's one-turn protect volatile
  return STATUS_IDS[key] || STATUS_IDS[key.replace(/ /g, '')] || (key.endsWith('protected') ? 'protect' : key);
};

/** The engine context the rule helpers read the field and the active Pokémon from (weather 'Clear' when none). */
export const engineContextOf = (session: any, combatants: any[]) =>
  ({ session, battleEngine: { weather: session?.field_effects?.weather || 'Clear', combatants } });

/** A status's length spec (StatusDurations): a campaign condition's own (by lowercased name) first, else by PS id. */
export const statusDuration = (s: unknown): StatusDuration | undefined =>
  CustomStatusDurations[String(s ?? '').toLowerCase()] || StatusDurations[statusId(s)];

/** A campaign condition's abbreviation, colour, cure text and catch DC modifier: by its name, else by PS id (a saved
 *  copy of an official status, e.g. 'brn' for Burned). Undefined for a status the campaign didn't write. */
export const statusDisplay = (s: unknown): StatusDisplay | undefined => {
  const name = String(s ?? '').toLowerCase();
  if (!name) return undefined;
  for (const k of [name, statusId(name)]) if (Object.hasOwn(CustomStatusDisplay, k)) return CustomStatusDisplay[k];
  return undefined;
};

/** What a Pokémon's conditions add to its catch DC: the sum of their campaign catch_dc_modifier (official ones add 0;
 *  their catch effect is the status multiplier). */
export const statusCatchDcModifier = (statuses: unknown[] | undefined): number =>
  (statuses || []).reduce<number>((sum, st: any) => sum + (statusDisplay(st?.type ?? st)?.catch_dc_modifier || 0), 0);

/** A status's StatusMechanics rules: under its lowercased name first (homebrew conditions), else under its PS id. */
export const statusRules = (s: unknown): Rule[] => {
  const name = String(s ?? '').toLowerCase();
  return StatusMechanics[name] || StatusMechanics[statusId(name)] || [];
};

/** The major statuses (one at a time; PS pokemon.status) by id, with the names the engine stores them under. */
const MAJOR_STATUS_NAMES: Record<string, string> = {
  brn: 'Burned', par: 'Paralyzed', slp: 'Asleep', frz: 'Frozen', psn: 'Poisoned', tox: 'Badly Poisoned'
};
/** Volatile conditions the engine stores (cleared on switch-out). */
const VOLATILE_STATUS_IDS = ['confusion', 'flinch', 'attract', 'disable', 'taunt', 'encore', 'torment', 'healblock', 'focus energy', 'dragon cheer', 'leechseed', 'partiallytrapped', 'protect', 'stall', 'protosynthesis', 'quarkdrive', 'gastroacid', 'magiccoat', 'embargo', 'yawn', 'perishsong', 'curse', 'roost', 'smackdown', 'trapped', 'octolock', 'endure', 'grudge', 'commanding', 'commanded', 'aquaring', 'ingrain', 'magnetrise', 'destinybond', 'helpinghand', 'defensecurl', 'minimize', 'glaiverush', 'followme', 'ragepowder', 'imprison', 'lockedmove', 'doubleshock', 'burnup', 'saltcure', 'syrupbomb', 'throatchop', 'beakblast', 'lockon', 'charge', 'stockpile', 'tarshot', 'nightmare', 'uproar', 'allyswitch'];

/** A campaign condition's Volatile box (StatusEditor), when the status is one; undefined otherwise. */
const customKind = (s: unknown) => (typeof s === 'string' && s && Object.hasOwn(CustomStatusKinds, s) ? CustomStatusKinds[s] : undefined);
/** One of the six major statuses, or a campaign condition not marked Volatile (it is the Pokémon's one major status). */
export const isMajorStatus = (s: unknown) => statusId(s) in MAJOR_STATUS_NAMES || customKind(s)?.is_volatile === false;
/** A volatile condition (cleared on switch-out, Baton Passed); a campaign condition's Volatile box decides for it. */
export const isVolatileStatus = (s: unknown) => customKind(s)?.is_volatile ?? VOLATILE_STATUS_IDS.includes(statusId(s));
/** The name a status is stored under: the engine's name for a major status ('burn' -> 'Burned'), otherwise as given. */
export const storedStatusName = (s: string) => MAJOR_STATUS_NAMES[statusId(s)] || s;

/**
 * Whether a status (stored or incoming) is the expected one, in any spelling. Expecting 'poison' also matches bad
 * poison, as PS checks `status === 'psn' || status === 'tox'` (Poison Heal, Toxic Boost, Merciless, Pecha Berry,
 * Immunity, the Poison type); expecting 'badly poisoned' matches only bad poison.
 */
export function statusMatches(actual: unknown, expected: unknown): boolean {
  const a = statusId(actual);
  const e = statusId(expected);
  return a === e || (e === 'psn' && a === 'tox');
}

export function hasStatus(combatant: any, expected: string): boolean {
  return (combatant?.status_conditions || []).some((s: any) => statusMatches(s.type ?? s, expected));
}

/** A weather's canonical name: what its rules say it counts_as (Sunshine counts as sun), else its own name. */
function canonicalWeather(name: string): string {
  const own = String(name || '').toLowerCase().trim();
  const countsAs = (WeatherMechanics[own] || []).flatMap(r => r.actions || []).find(a => a.id === 'counts_as');
  return String(countsAs?.parameters?.weather || own).toLowerCase().trim();
}

export const weatherMatches = (active: string, expected: string) => canonicalWeather(active) === canonicalWeather(expected);

/**
 * A weather's rules plus those of the weather it counts_as (and so on), for its damage modifiers and move failures:
 * a homebrew weather that only counts_as sun boosts Fire like sun. Not for end-of-turn effects (Snow counts as hail
 * but deals no damage).
 */
export function weatherRuleChain(name: string): Rule[] {
  const rules: Rule[] = [];
  const seen = new Set<string>();
  let current = String(name || '').toLowerCase().trim();
  while (current && !seen.has(current)) {
    seen.add(current);
    const own = WeatherMechanics[current] || [];
    rules.push(...own);
    current = String(own.flatMap(r => r.actions || []).find(a => a.id === 'counts_as')?.parameters?.weather || '').toLowerCase().trim();
  }
  return rules;
}

/** 'Sleep Powder', 'sleep_powder' -> 'sleep-powder' */
export const moveSlug = (move: any) => String(move?.name || move?.id || move || '').toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/['’]/g, '');

/** PS mimic: the copied move's slot goes back to Mimic (switch-out, the next battle); `mimicked` = { move, slot, details } */
export const unmimic = (moves: Record<string, any> = {}, mimicked: { move: string; slot: string; details: any }) =>
  Object.fromEntries(Object.entries(moves).map(([k, v]) => (k === mimicked.move ? [mimicked.slot, mimicked.details] : [k, v])));

/** PS lockon.condition (on the user, effectState.target): its moves on that target can't miss or be dodged */
export const isLockedOn = (attacker: any, target: any) => !!target && target.id !== attacker?.id &&
  (attacker?.status_conditions || []).some((s: any) => statusId(s.type) === 'lockon' && s.target_id === target.id);

/** Flags PS has no flag for, derived from the move's PS fields (Reckless: move.recoil || move.hasCrashDamage; ...). */
const PS_DERIVED_FLAGS: Record<string, (ps: PsMove) => boolean> = {
  recoil: ps => !!(ps.recoil || ps.hasCrashDamage),
  multihit: ps => !!ps.multihit,
  secondary: ps => !!ps.hasSecondary,
  ohko: ps => !!ps.ohko,
  sleepusable: ps => !!ps.sleepUsable,
  thawstarget: ps => !!ps.thawsTarget,
  // a flinch secondary (PS stench / kingsrock onModifyMove skip such moves)
  flinch: ps => (ps.secondaries || []).some(s => s.volatileStatus === 'flinch')
};

/**
 * A move has a flag when its own data says so (homebrew flags; official moves carry their PS flags after
 * withShowdownData), when it is an official move whose PS data has it (PS `flags`, or a derived one above), or
 * when it is listed under that name in moveGroups.json (groups PS has no flag for: ohko, direct_damage...).
 * Names compare without separators, so 'Self Destruct', 'self-destruct' and 'selfdestruct' all match.
 */
export function moveHasFlag(move: any, flag: string): boolean {
  if ((move?.flags || []).some((f: string) => String(f).toLowerCase() === flag)) return true;
  const ps = getPsMove(move);
  if (ps && (ps.flags.includes(flag) || PS_DERIVED_FLAGS[flag]?.(ps))) return true;
  const bare = (s: string) => s.replace(/-/g, '');
  const id = bare(moveSlug(move));
  return ((moveGroups as Record<string, string[]>)[flag] || []).some(m => bare(m) === id);
}

/**
 * What a pivot_move hands to the replacement: pass_stat_stages (Baton Pass: stat stages and volatiles, PS
 * copyVolatileFrom) and pass_substitute (Baton Pass, and Shed Tail's new substitute). Homebrew saved before these
 * booleans has pivot_type 'baton-pass' / 'shed-tail', read the same way.
 */
export function pivotPasses(p: any): { stages: boolean; substitute: boolean } {
  const legacy = String(p?.pivot_type || '');
  const flag = (v: any, fallback: boolean) => (v === undefined || v === null || v === '' ? fallback : v === true || String(v).toLowerCase() === 'true');
  return {
    stages: flag(p?.pass_stat_stages, legacy === 'baton-pass'),
    substitute: flag(p?.pass_substitute, legacy === 'baton-pass' || legacy === 'shed-tail')
  };
}
