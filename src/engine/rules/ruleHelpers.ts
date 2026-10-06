// Small shared helpers for the rule engine and the turn pipeline. They import only data, so anything can use them.
import { WeatherMechanics } from '../data/fields';
import type { Rule } from './RuleEvaluator';
import moveGroups from '../data/moveGroups.json';
import { getPsMove, type PsMove } from '../psMoves';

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

export function getHighestBaseStatKey(pokemon: any): string {
  const stats = pokemon.base_stats || {};
  const values = [
    { key: 'attack', val: stats.attack ?? stats.Attack ?? 0 },
    { key: 'defense', val: stats.defense ?? stats.Defense ?? 0 },
    { key: 'special-attack', val: stats['special-attack'] ?? stats.special_attack ?? stats['Sp. Atk'] ?? 0 },
    { key: 'special-defense', val: stats['special-defense'] ?? stats.special_defense ?? stats['Sp. Def'] ?? 0 },
    { key: 'speed', val: stats.speed ?? stats.Speed ?? 0 }
  ];
  let highest = values[0];
  for (const v of values) {
    if (v.val > highest.val) highest = v;
  }
  return highest.key;
}

const STATUS_ALIASES: Record<string, string> = {
  paralysis: 'paralyzed', paralyzed: 'paralysis',
  sleep: 'asleep', asleep: 'sleep',
  poison: 'poisoned', poisoned: 'poison',
  confusion: 'confused', confused: 'confusion'
};

/** True when a stored status type is the named status ('sleep' matches 'asleep' etc.). */
function statusMatches(actualType: string, expected: string): boolean {
  const actual = String(actualType || '').toLowerCase();
  const exp = String(expected || '').toLowerCase().trim();
  return actual === exp || STATUS_ALIASES[actual] === exp;
}

export function hasStatus(combatant: any, expected: string): boolean {
  return (combatant?.status_conditions || []).some((s: any) => statusMatches(s.type, expected));
}

export const MAJOR_STATUSES = ['asleep', 'frozen', 'paralyzed', 'poisoned', 'badly poisoned', 'burned'];
export const VOLATILE_STATUSES = ['confused', 'flinch', 'infatuated', 'focus energy', 'dragon cheer'];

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
export const moveSlug = (move: any) => String(move?.name || move?.id || move || '').toLowerCase().trim().replace(/[\s_]+/g, '-');

/** Flags PS has no flag for, derived from the move's PS fields (Reckless: move.recoil || move.hasCrashDamage; ...). */
const PS_DERIVED_FLAGS: Record<string, (ps: PsMove) => boolean> = {
  recoil: ps => !!(ps.recoil || ps.hasCrashDamage),
  multihit: ps => !!ps.multihit,
  secondary: ps => !!ps.hasSecondary,
  ohko: ps => !!ps.ohko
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
