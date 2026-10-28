// Game XP (TARGET Decision 10, levelling mode 'xp'; DOCS/homebrew/LEVELLING.md has the sources).
//
// Growth rates: PokéAPI /growth-rate/{name} levels[] (fetched 2026-10-28 into engine/data/growthRates.json: the total
// experience needed for levels 1-100 in each of the six groups; a species' group is pokemon-species.growth_rate).
// Gain: Bulbapedia "Experience" > Gain formula, the Gen VII+ scaled formula (Gen VII, VIII and IX all use it, so it is
// the current games' rule; Gen V's variant differs only by its trainer bonus and square-root rounding):
//   ΔEXP = (b·L/5 · 1/s · ((2L + 10) / (L + Lp + 10))^2.5 + 1) · t · e · v · f · p
// b = the foe's PokéAPI base_experience, L = the foe's level, Lp = the winner's level, s = 1 for a participant and 2
// for a party member that didn't battle with Exp. Share on (Gen VI+), e = 1.5 with a Lucky Egg, f = 4915/4096 at 220+
// friendship (Gen VIII+). There is no trainer-battle bonus from Gen VII on (Bulbapedia: "If the battle is a Trainer
// battle (Gen I-Gen VI)"). Not modelled: t (traded / other-language Pokémon: no original-trainer language data), v (past
// its evolution level without evolving), p (Exp. Point Power / Exp. Charm: no such items in the app).
// Rounding (Bulbapedia, same section): the base part is integer division; from Gen V on each multiplier rounds,
// "rounding down at 0.5".
import GROWTH from '../engine/data/growthRates.json';
import { isPlayerTrainer } from './trainerRole';
import type { PokemonInstance, Trainer } from '../schema';

export type GrowthRate = keyof typeof GROWTH;
export const GROWTH_RATES = GROWTH as Record<GrowthRate, number[]>;
export const DEFAULT_RATE: GrowthRate = 'medium';

const curve = (rate?: string | null) => GROWTH_RATES[(rate && rate in GROWTH_RATES ? rate : DEFAULT_RATE) as GrowthRate];

/** Total experience at the start of `level` (1-100) in a growth group. */
export const experienceForLevel = (rate: string | null | undefined, level: number): number =>
  curve(rate)[Math.min(100, Math.max(1, Math.floor(Number(level) || 1))) - 1];

/** The level a total experience reaches (the highest level whose threshold it meets). */
export function levelForExperience(rate: string | null | undefined, experience: number): number {
  const c = curve(rate);
  let level = 1;
  while (level < 100 && Number(experience) >= c[level]) level++;
  return level;
}

/** A Pokémon's stored experience, or the minimum for its level when none is stored yet. */
export const experienceOf = (p: { experience?: number | null; level?: number; growth_rate?: string | null }): number =>
  Math.max(Number(p.experience) || 0, experienceForLevel(p.growth_rate, Number(p.level) || 1));

/** Round, with .5 going down (Bulbapedia: "standard rounding ... rounding down at 0.5"). */
const roundHalfDown = (x: number) => (x - Math.floor(x) > 0.5 ? Math.ceil(x) : Math.floor(x));

export const LUCKY_EGG = 'lucky-egg';
export const HIGH_FRIENDSHIP = 220;

export interface XpGainInput {
  /** The defeated Pokémon's base experience yield (PokéAPI base_experience). */
  baseExp: number;
  /** The defeated Pokémon's level. */
  foeLevel: number;
  /** The winner's level (before any of this battle's experience: Gen VI+ gains all at once). */
  level: number;
  /** false = a party member that didn't battle, getting the Exp. Share half (s = 2). */
  participated?: boolean;
  heldItem?: string | null;
  friendship?: number;
}

/** One defeated Pokémon's experience for one recipient (the Gen VII+ scaled formula above). */
export function xpGain({ baseExp, foeLevel, level, participated = true, heldItem, friendship }: XpGainInput): number {
  const b = Math.max(0, Number(baseExp) || 0), L = Math.max(1, Number(foeLevel) || 1), Lp = Math.max(1, Number(level) || 1);
  const s = participated ? 1 : 2;
  const base = Math.floor(Math.floor((b * L) / 5) / s);
  let exp = Math.floor(base * Math.pow((2 * L + 10) / (L + Lp + 10), 2.5)) + 1;
  if (heldItem === LUCKY_EGG) exp = roundHalfDown(exp * 1.5);
  if (Number(friendship) >= HIGH_FRIENDSHIP) exp = roundHalfDown((exp * 4915) / 4096);
  return exp;
}

/** Bulbapedia "Exp. Candy": XS 100, S 800, M 3,000, L 10,000, XL 30,000 Exp. Points. */
export const EXP_CANDY: Record<string, number> = {
  'exp-candy-xs': 100, 'exp-candy-s': 800, 'exp-candy-m': 3000, 'exp-candy-l': 10000, 'exp-candy-xl': 30000,
};

/** Items that change a level or experience: only the DM uses them (firestore.rules ownerKeepsLevel). */
export const isLevelItem = (itemKey: string): boolean => itemKey === 'rare-candy' || Object.hasOwn(EXP_CANDY, itemKey);

/** The XP bar: experience into the current level, the level's span, and what's left to the next (0 at level 100). */
export function xpProgress(p: { experience?: number | null; level?: number; growth_rate?: string | null }) {
  const level = Math.min(100, Math.max(1, Number(p.level) || 1));
  const exp = experienceOf(p);
  if (level >= 100) return { into: 1, span: 1, toNext: 0 };
  const start = experienceForLevel(p.growth_rate, level), next = experienceForLevel(p.growth_rate, level + 1);
  return { into: Math.max(0, exp - start), span: Math.max(1, next - start), toNext: Math.max(0, next - exp) };
}

export interface XpFoe { id: string; name: string; species_id: string; level: number }
export interface XpRecipient { id: string; name: string; species_id: string; level: number; participated: boolean; fainted: boolean }

/**
 * Who a battle's experience is for, read at End battle before the NPC teams heal: every fainted foe (stored NPC
 * Pokémon and the session's wild ones), the player Pokémon that battled (the session's player team), and with Exp.
 * Share the players' other party Pokémon (Gen VI+: "any Pokémon that did not participate in battle will receive half").
 */
export function xpBattleOf(session: any, pokemon: PokemonInstance[], trainers: Trainer[], expShare: boolean): { foes: XpFoe[]; recipients: XpRecipient[] } {
  const byId = (id: string) => pokemon.find(p => p.id === id);
  const foes = [
    ...(session?.opponentTeamIds || []).map(byId).filter(Boolean),
    ...(session?.customOpponents || []),
  ].filter((p: any) => Number(p.current_hp) <= 0)
    .map((p: any) => ({ id: p.id, name: p.nickname || p.name, species_id: p.species_id || p.name, level: Number(p.level) || 1 }));
  const battled = new Set<string>(session?.playerTeamIds || []);
  const players = trainers.filter(t => (session?.playerTrainerIds || []).includes(t.id) && isPlayerTrainer(t));
  const ids = [...battled, ...(expShare ? players.flatMap(t => (t.active_party || []).filter((x): x is string => !!x)) : [])];
  const recipients = [...new Set(ids)].map(byId).filter((p): p is PokemonInstance => !!p).map(p => ({
    id: p.id, name: p.nickname || p.name, species_id: p.species_id || p.name, level: Number(p.level) || 1,
    participated: battled.has(p.id), fainted: !(Number(p.current_hp) > 0),
  }));
  return { foes, recipients };
}

/**
 * Each recipient's experience from all the foes, at its level before the battle's experience (Gen VI+ gains it all at
 * once: Bulbapedia "the experience gained is based on the user's level before gaining any of the experience").
 * Fainted Pokémon gain none.
 */
export function xpAwards(foes: { level: number; baseExp: number }[], recipients: (XpRecipient & { held_item_id?: string | null; friendship?: number })[]): Record<string, number> {
  return Object.fromEntries(recipients.map(r => [r.id, r.fainted ? 0 : foes.reduce((sum, f) =>
    sum + xpGain({ baseExp: f.baseExp, foeLevel: f.level, level: r.level, participated: r.participated, heldItem: r.held_item_id, friendship: r.friendship }), 0)]));
}
