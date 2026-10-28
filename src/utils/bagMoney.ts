// Bag & money: the per-campaign settings (DOCS/homebrew/TARGET.md Decisions 11 and 19).
// Stored as flat fields on the campaign doc, next to ability_score_method; firestore.rules reads
// bag_mode, open_oversight and player_trading with the same defaults as bagSettingsOf.

export type BagMode = 'open' | 'shop' | 'dm_only';
export type ShopScope = 'campaign' | 'location';
export type PrizeMoneyMode = 'formula' | 'manual';
export type StartingMoneyMode = 'campaign' | 'per_trainer';
export type OpenOversight = 'log' | 'undo' | 'approval';

export interface BagSettings {
  bag_mode: BagMode;
  shop_scope: ShopScope;
  /** What a shop pays for an item, as a percentage of its buy price */
  sell_percent: number;
  prize_money: PrizeMoneyMode;
  starting_money: StartingMoneyMode;
  starting_money_amount: number;
  open_oversight: OpenOversight;
  player_trading: boolean;
}

/**
 * Starting money: Bulbapedia "Pokémon Dollar" > Acquisition: the player begins with ₽3,000 in Generations I to VI
 * (₽5,000 in Gen VII, ₽1,000 in SwSh, ₽8,000 in BDSP, ₽0 in PLA/SV, ₽10,000 in Z-A).
 * Selling price: half the buy price in the games (Decision 19).
 */
export const DEFAULT_STARTING_MONEY = 3000;

export const DEFAULT_BAG_SETTINGS: BagSettings = {
  bag_mode: 'open',
  shop_scope: 'campaign',
  sell_percent: 50,
  prize_money: 'formula',
  starting_money: 'campaign',
  starting_money_amount: DEFAULT_STARTING_MONEY,
  open_oversight: 'undo',
  player_trading: true,
};

export const BAG_MODES: { id: BagMode; label: string; help: string }[] = [
  { id: 'open', label: 'Open', help: 'Players add items and change their own money. Every change is logged.' },
  { id: 'shop', label: 'Shop', help: 'Players buy and sell through the shops you stock. They can’t add other items.' },
  { id: 'dm_only', label: 'DM only', help: 'Only you change bags and money. Players can look.' },
];

export const OVERSIGHT_MODES: { id: OpenOversight; label: string }[] = [
  { id: 'log', label: 'Log only' },
  { id: 'undo', label: 'Log, and I can undo' },
  { id: 'approval', label: 'I approve each change first' },
];

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly unknown[]).includes(v) ? (v as T) : fallback;

const wholeNumber = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

/** A campaign's bag settings, every missing or bad field read as its default (no migration needed). */
export const bagSettingsOf = (campaign?: Partial<Record<string, unknown>> | null): BagSettings => {
  const c = campaign || {};
  const d = DEFAULT_BAG_SETTINGS;
  return {
    bag_mode: pick(c.bag_mode, ['open', 'shop', 'dm_only'] as const, d.bag_mode),
    shop_scope: pick(c.shop_scope, ['campaign', 'location'] as const, d.shop_scope),
    sell_percent: wholeNumber(c.sell_percent, d.sell_percent, 0, 100),
    prize_money: pick(c.prize_money, ['formula', 'manual'] as const, d.prize_money),
    starting_money: pick(c.starting_money, ['campaign', 'per_trainer'] as const, d.starting_money),
    starting_money_amount: wholeNumber(c.starting_money_amount, d.starting_money_amount, 0, 1e9),
    open_oversight: pick(c.open_oversight, ['log', 'undo', 'approval'] as const, d.open_oversight),
    // rules: player_trading != false
    player_trading: c.player_trading !== false,
  };
};

/** What a new player trainer starts with ('per_trainer': the DM types it in, defaulting to the same amount). */
export const startingMoneyOf = (settings: BagSettings): number => settings.starting_money_amount;

