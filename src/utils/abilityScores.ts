// Trainer ability scores (DOCS/trainers/CONVERSION_DRAFT.md section 1; SRD 5.2.1 "Generate Your Scores").
// Display only: the app never rolls, it shows the modifier for the table.

export const ABILITIES = [
  { key: 'str', short: 'Str', label: 'Strength' },
  { key: 'dex', short: 'Dex', label: 'Dexterity' },
  { key: 'con', short: 'Con', label: 'Constitution' },
  { key: 'int', short: 'Int', label: 'Intelligence' },
  { key: 'wis', short: 'Wis', label: 'Wisdom' },
  { key: 'cha', short: 'Cha', label: 'Charisma' },
] as const;

export type AbilityKey = typeof ABILITIES[number]['key'];
export type AbilityScores = Record<AbilityKey, number>;
export type AbilityScoreMethod = 'standard_array' | 'point_buy' | 'manual';

export const ABILITY_SCORE_METHODS: { id: AbilityScoreMethod; label: string }[] = [
  { id: 'manual', label: 'Manual (any scores)' },
  { id: 'standard_array', label: 'Standard array (15, 14, 13, 12, 10, 8)' },
  { id: 'point_buy', label: 'Point buy (27 points)' },
];

export const DEFAULT_SCORE = 10;
/** Free entry bounds (manual and the DM). */
export const MIN_SCORE = 1;
export const MAX_SCORE = 30;

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/** SRD 5.2.1 "Ability Score Point Costs" (p. 21): 27 points, scores 8–15. */
export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_MIN = 8;
export const POINT_BUY_MAX = 15;
export const POINT_BUY_COSTS: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

/** SRD: modifier = floor((score − 10) / 2). */
export const abilityModifier = (score: number): number => Math.floor((score - 10) / 2);

/** "+2", "+0", "−1" (a real minus sign, so the column lines up in tabular-nums). */
export const formatModifier = (mod: number): string => (mod < 0 ? `\u2212${Math.abs(mod)}` : `+${mod}`);

/** A trainer's scores with every missing or non-numeric field read as 10 (no migration needed). */
export const readAbilityScores = (stored?: Partial<Record<string, unknown>> | null): AbilityScores => {
  const out = {} as AbilityScores;
  for (const { key } of ABILITIES) {
    const v = stored?.[key];
    out[key] = typeof v === 'number' && Number.isInteger(v) ? v : DEFAULT_SCORE;
  }
  return out;
};

/** Points spent, or null when a score is outside 8–15 (not a legal point-buy score). */
export const pointBuyCost = (scores: AbilityScores): number | null => {
  let total = 0;
  for (const { key } of ABILITIES) {
    const cost = POINT_BUY_COSTS[scores[key]];
    if (cost === undefined) return null;
    total += cost;
  }
  return total;
};

export const isPointBuyValid = (scores: AbilityScores): boolean => {
  const cost = pointBuyCost(scores);
  return cost !== null && cost <= POINT_BUY_BUDGET;
};

/** Every standard-array value used exactly once. */
export const isStandardArrayValid = (scores: AbilityScores): boolean => {
  const values = ABILITIES.map(a => scores[a.key]).sort((a, b) => b - a);
  return values.every((v, i) => v === STANDARD_ARRAY[i]);
};

export const isManualValid = (scores: AbilityScores): boolean =>
  ABILITIES.every(({ key }) => Number.isInteger(scores[key]) && scores[key] >= MIN_SCORE && scores[key] <= MAX_SCORE);

export const areScoresValid = (scores: AbilityScores, method: AbilityScoreMethod): boolean =>
  method === 'standard_array' ? isStandardArrayValid(scores)
    : method === 'point_buy' ? isPointBuyValid(scores)
      : isManualValid(scores);

interface AbilitySettings { ability_score_method?: string | null; players_edit_ability_scores?: boolean | null }

/** Unset = 'manual' (schema default). */
export const abilityScoreMethodOf = (campaign?: AbilitySettings | null): AbilityScoreMethod => {
  const m = campaign?.ability_score_method;
  return m === 'standard_array' || m === 'point_buy' ? m : 'manual';
};

/** Unset = allowed (schema default; firestore.rules checks `!= false` the same way). */
export const playersMayEditAbilityScores = (campaign?: AbilitySettings | null): boolean =>
  campaign?.players_edit_ability_scores !== false;
