/**
 * The program never rolls. Every chance event in battle goes through rollFor: the DM rolls real dice at
 * the table and enters the answer (yes/no, a pick from a list, or a number). Answers live in the DM's
 * dmOverrides map, keyed by roll key.
 *
 * While resolveTurn runs, every roll it asks for is recorded, so a dry run lists exactly the rolls the
 * turn needs. An unanswered roll returns its `assume` value (so the dry run can keep going and show
 * the rolls behind it) and stays in the list; DMBattlePage won't execute until all are answered.
 */
import { displayName, pokemonName } from '../utils/slug';

export interface RollChoice {
  value: string;
  label: string;
}

interface RollSpec {
  /** Yes/no roll: percent chance of "yes". */
  chance?: number;
  /** Pick one from a list. */
  choices?: RollChoice[];
  /** Number roll: integer from min to max. */
  min?: number;
  max?: number;
  /** What the dry run uses until the DM answers. */
  assume?: boolean | string | number;
}

export interface Roll extends RollSpec {
  key: string;
  label: string;
}

type RollAnswers = Record<string, any>;

let recording: { answers: RollAnswers; rolls: Roll[] } | null = null;

/**
 * A Pokémon's name in a roll prompt or choice chip: its nickname or name as stored, first letter capitalised
 * (pokemonName), else its species id as a label ('mr-mime' -> 'Mr Mime'). Log lines keep the engine's own names.
 */
export const rollName = (c: any, fallback = 'the user'): string =>
  c?.nickname || c?.name ? pokemonName(c) : c?.species_id ? displayName(String(c.species_id)) : fallback;

/** A move, status, type or other id in a roll prompt or choice chip: 'u-turn' -> 'U Turn' (displayName). */
export const rollLabel = (id: unknown): string => displayName(String(id ?? ''));

/** Exact percentage, at most 2 decimals: 33.3333 -> "33.33%". */
export const formatChance = (chance: number) => `${Math.round(chance * 100) / 100}%`;

/** Whether `answer` is a valid answer to `roll`. */
export function isAnswered(roll: RollSpec, answer: unknown): boolean {
  if (roll.choices) return roll.choices.some(c => c.value === answer);
  if (roll.min !== undefined && roll.max !== undefined) {
    return typeof answer === 'number' && Number.isInteger(answer) && answer >= roll.min && answer <= roll.max;
  }
  return typeof answer === 'boolean';
}

/** A roll with only one possible outcome needs no dice. */
function forcedOutcome(spec: RollSpec): boolean | string | number | undefined {
  if (spec.choices) return spec.choices.length <= 1 ? spec.choices[0]?.value : undefined;
  if (spec.min !== undefined && spec.max !== undefined) return spec.min >= spec.max ? spec.min : undefined;
  const chance = spec.chance ?? 100;
  if (chance >= 100) return true;
  if (chance <= 0) return false;
  return undefined;
}

/**
 * Ask the table for a roll. Returns the DM's answer, or `assume` (default: no / first choice / max)
 * when there is none yet. `answers` defaults to the answers of the turn being resolved.
 */
export function rollFor(key: string, label: string, spec: RollSpec, answers?: RollAnswers): any {
  const store = answers ?? recording?.answers ?? {};
  const answer = store[key];
  const forced = forcedOutcome(spec);
  if (forced !== undefined) return isAnswered(spec, answer) ? answer : forced;

  const roll: Roll = { key, label, ...spec };
  if (spec.chance !== undefined) roll.label = `${label} (${formatChance(spec.chance)})`;
  if (spec.min !== undefined && spec.max !== undefined) roll.label = `${label} (${spec.min}–${spec.max})`;
  if (recording && !recording.rolls.some(r => r.key === key)) recording.rolls.push(roll);

  if (isAnswered(spec, answer)) return answer;
  if (spec.assume !== undefined) return spec.assume;
  if (spec.choices) return spec.choices[0].value;
  if (spec.max !== undefined) return spec.max;
  return false;
}

/** Runs `fn` and returns its result plus every roll it asked for. */
export function recordRolls<T>(answers: RollAnswers, fn: () => T): { result: T; rolls: Roll[] } {
  const previous = recording;
  recording = { answers, rolls: [] };
  try {
    const result = fn();
    return { result, rolls: recording.rolls };
  } finally {
    recording = previous;
  }
}

/** Rolls the DM hasn't answered yet. */
export const unansweredRolls = (rolls: Roll[], answers: RollAnswers) => rolls.filter(r => !isAnswered(r, answers[r.key]));

/** Shared key for per-hit move rolls, so the preview and the resolver read the same answer. */
export function moveRollKey(kind: 'willHit' | 'isCrit' | 'damageRoll', actorId: string, moveName: string, targetId: string, hitIndex = 0): string {
  return `${kind}_${actorId}_with_${moveName.replace(/ /g, '_')}_on_${targetId}${hitIndex > 0 ? `_hit_${hitIndex}` : ''}`;
}

/**
 * Key for a move's secondary-effect roll. PS sim/battle-actions.ts secondaries() rolls each secondary separately, on
 * every hit (`for (const secondary of secondaries) { const secondaryRoll = this.battle.random(100);`), so Fire Fang's
 * burn and flinch are two rolls. The first secondary of the first hit keeps the old key.
 */
export function secondaryRollKey(actorId: string, moveName: string, targetId: string, secondaryIndex = 0, hitIndex = 0): string {
  return `willApplyEffect_${actorId}_${moveName.replace(/ /g, '_')}_on_${targetId}` +
    `${secondaryIndex > 0 ? `_effect_${secondaryIndex + 1}` : ''}${hitIndex > 0 ? `_hit_${hitIndex}` : ''}`;
}

/** Damage roll range (the official 85-100% random factor). */
export const DAMAGE_ROLL_MIN = 85;
export const DAMAGE_ROLL_MAX = 100;
