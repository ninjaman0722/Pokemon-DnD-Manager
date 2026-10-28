// Levelling: the per-campaign mode (DOCS/homebrew/TARGET.md Decisions 10 and 20, DOCS/homebrew/LEVELLING.md).
// Stored as flat fields on the campaign doc, like the Bag & money settings (utils/bagMoney.ts). Every mode ends in the
// shared level-up step (utils/levelUp.ts levelUpTo) and the one level-up dialog (organisms/modals/LevelUpDialog).

export type LevellingMode = 'xp' | 'milestone' | 'party_level';

export interface LevellingSettings {
  levelling_mode: LevellingMode;
  /** The party's shared level (party_level mode): player Pokémon are raised to it, opponents default to it. */
  party_level: number;
  /**
   * XP mode: party members that didn't battle get half (Gen VI+ Exp. Share, Bulbapedia "Experience" > s: "2 when
   * calculating the experience of a Pokémon that did not participate in battle and if Exp. Share is turned on").
   */
  exp_share: boolean;
}

export const DEFAULT_LEVELLING: LevellingSettings = { levelling_mode: 'milestone', party_level: 5, exp_share: true };

export const LEVELLING_MODES: { id: LevellingMode; label: string; help: string }[] = [
  { id: 'milestone', label: 'Milestone', help: 'You level Pokémon up by hand with the Level up button.' },
  { id: 'party_level', label: 'Party level', help: 'One shared level. Raising it raises every player Pokémon, party and PC; catches join at it.' },
  { id: 'xp', label: 'Game XP', help: 'Pokémon gain experience after each battle (the games’ formula); you can add bonus XP.' },
];

const clampLevel = (v: unknown, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(100, n) : fallback;
};

/** The campaign's levelling settings, with defaults for anything unset or invalid. */
export function levellingOf(campaign: Record<string, unknown> | null | undefined): LevellingSettings {
  const c = campaign || {};
  const mode = LEVELLING_MODES.some(m => m.id === c.levelling_mode) ? (c.levelling_mode as LevellingMode) : DEFAULT_LEVELLING.levelling_mode;
  return {
    levelling_mode: mode,
    party_level: clampLevel(c.party_level, DEFAULT_LEVELLING.party_level),
    exp_share: c.exp_share === undefined ? DEFAULT_LEVELLING.exp_share : c.exp_share !== false,
  };
}
