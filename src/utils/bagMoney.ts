import { displayName } from './slug';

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

// ---------------------------------------------------------------------------------------------
// Bag & money activity log (campaigns/{id}/bag_log). A change is stored as a delta per trainer, so an undo or a
// late approval applies to the bag as it is now, not to a stale copy.

/** The inventory item fields we keep (InventoryItem in schema/index.ts). */
export type BagItem = { id: string; name: string; quantity: number; category?: string; sprite_url?: string; effect_text?: string; [k: string]: unknown };
export type Inventory = Record<string, BagItem>;
export interface BagState { money: number; inventory: Inventory }

/** qty > 0 adds, < 0 removes; `item` is a snapshot so an item the bag no longer holds can come back (undo, a sale reversed). */
export interface ItemDelta { qty: number; item?: BagItem }
export interface BagDelta { money?: number; items?: Record<string, ItemDelta> }
/** Money and the quantity of every item the delta touches. */
export interface BagSnapshot { money: number; items: Record<string, number> }

export type BagLogKind = 'edit' | 'use' | 'buy' | 'sell' | 'trade' | 'prize' | 'undo';
export type BagLogStatus = 'applied' | 'pending' | 'rejected' | 'reverted';

export interface BagLogEntry {
  id: string;
  campaign_id: string;
  trainer_ids: string[];
  deltas: Record<string, BagDelta>;
  before: Record<string, BagSnapshot>;
  after: Record<string, BagSnapshot>;
  kind: BagLogKind;
  summary: string;
  actor_uid: string;
  actor_role: 'dm' | 'player';
  actor_name: string;
  status: BagLogStatus;
  at?: { toMillis?: () => number; seconds?: number } | null;
  shop_id?: string;
  /** undo entries point at the entry they reverted */
  reverts?: string;
  decided_by?: string;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Firestore rejects `undefined`; stored snapshots drop it (and anything else that isn't plain data). */
export const plainItem = (item: Partial<BagItem> & { id: string }): BagItem =>
  JSON.parse(JSON.stringify({ ...item, quantity: num(item.quantity) }));

export const bagStateOf = (t: { money?: unknown; inventory?: unknown } | null | undefined): BagState => ({
  money: Math.max(0, num(t?.money)),
  inventory: (t?.inventory && typeof t.inventory === 'object' ? t.inventory : {}) as Inventory,
});

/** What changed between two bag states (money, and every item whose quantity moved). */
export const diffBag = (before: BagState, after: BagState): BagDelta => {
  const delta: BagDelta = {};
  const dm = num(after.money) - num(before.money);
  if (dm !== 0) delta.money = dm;
  const ids = new Set([...Object.keys(before.inventory || {}), ...Object.keys(after.inventory || {})]);
  const items: Record<string, ItemDelta> = {};
  for (const id of ids) {
    const b = before.inventory?.[id];
    const a = after.inventory?.[id];
    const dq = num(a?.quantity) - num(b?.quantity);
    if (dq !== 0) items[id] = { qty: dq, item: plainItem({ ...(a || b)!, id, quantity: 1 }) };
  }
  if (Object.keys(items).length) delta.items = items;
  return delta;
};

export const isEmptyDelta = (d: BagDelta): boolean => !d.money && !Object.keys(d.items || {}).length;

export const invertDelta = (d: BagDelta): BagDelta => {
  const out: BagDelta = {};
  if (d.money) out.money = -d.money;
  if (d.items) out.items = Object.fromEntries(Object.entries(d.items).map(([id, x]) => [id, { ...x, qty: -x.qty }]));
  return out;
};

export class BagError extends Error {}

/**
 * The bag after a delta. `strict` (purchases, approvals, trades) refuses to spend money or items the trainer doesn't
 * have; otherwise (a DM undo after the player already spent it) values stop at 0.
 */
export const applyBagDelta = (state: BagState, d: BagDelta, strict = true): BagState => {
  const money = num(state.money) + num(d.money);
  if (strict && money < 0) throw new BagError(`Not enough money: ₽${num(state.money).toLocaleString()} available.`);
  const inventory: Inventory = { ...(state.inventory || {}) };
  for (const [id, x] of Object.entries(d.items || {})) {
    const have = num(inventory[id]?.quantity);
    const next = have + num(x.qty);
    if (strict && next < 0) throw new BagError(`Not enough ${inventory[id]?.name || x.item?.name || id}: ${have} in the bag.`);
    if (next <= 0) delete inventory[id];
    else inventory[id] = { ...(inventory[id] || plainItem({ ...(x.item || { id, name: id }), id })), quantity: next };
  }
  return { money: Math.max(0, money), inventory };
};

export const snapshotOf = (state: BagState, d: BagDelta): BagSnapshot => ({
  money: num(state.money),
  items: Object.fromEntries(Object.keys(d.items || {}).map(id => [id, num(state.inventory?.[id]?.quantity)])),
});

const itemLabel = (id: string, x: ItemDelta) => displayName(x.item?.name ? String(x.item.name) : id);
const signed = (n: number) => (n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`);

/** "+₽500, Potion +2, Antidote −1" */
export const describeDelta = (d: BagDelta): string => {
  const parts: string[] = [];
  if (d.money) parts.push(`${d.money > 0 ? '+' : '\u2212'}₽${Math.abs(d.money).toLocaleString()}`);
  for (const [id, x] of Object.entries(d.items || {})) parts.push(`${itemLabel(id, x)} ${signed(x.qty)}`);
  return parts.join(', ') || 'No change';
};

// ---------------------------------------------------------------------------------------------
// What a player may do in each mode. firestore.rules enforces dm_only, the approval queue and trading off; the
// shop's prices and "no arbitrary items in Shop mode" are app-only (rules can't check prices; the log shows them).

export type PlayerAction = 'edit' | 'use' | 'shop' | 'trade';
export type WriteRoute = 'direct' | 'request' | 'blocked';

export const playerRoute = (s: BagSettings, action: PlayerAction): WriteRoute => {
  if (s.bag_mode === 'dm_only') return 'blocked';
  if (action === 'trade' && !s.player_trading) return 'blocked';
  if (s.bag_mode === 'shop') return action === 'edit' ? 'blocked' : 'direct';
  // open
  if (action === 'shop') return 'blocked';
  if (s.open_oversight === 'approval') return action === 'use' ? 'blocked' : 'request';
  return 'direct';
};

/** The DM can revert applied entries unless the campaign chose "log only". */
export const dmCanUndo = (s: BagSettings): boolean => s.open_oversight !== 'log';

export const BLOCKED_MESSAGE: Record<BagMode, string> = {
  dm_only: 'Your DM manages bags and money in this campaign.',
  shop: 'In this campaign you buy and sell items through the Shop.',
  open: 'Your DM approves bag changes first: this one can’t be sent as a request. Ask your DM.',
};

export const entryMillis = (e: BagLogEntry): number => e.at?.toMillis?.() ?? (e.at?.seconds ? e.at.seconds * 1000 : Date.now());

/** "₽3,000 → ₽2,800 · Potion 0 → 1" for one trainer (before/after are stored once the change applied). */
export const beforeAfter = (b?: BagSnapshot, a?: BagSnapshot, names: Record<string, string> = {}): string => {
  if (!b) return '';
  const parts: string[] = [];
  if (!a || a.money !== b.money) parts.push(`₽${b.money.toLocaleString()}${a ? ` → ₽${a.money.toLocaleString()}` : ''}`);
  for (const id of Object.keys(b.items || {})) parts.push(`${displayName(names[id] || id)} ${b.items[id]}${a ? ` → ${a.items?.[id] ?? 0}` : ''}`);
  return parts.join(' · ');
};

// ---------------------------------------------------------------------------------------------
// Shops (campaigns/{id}/shops/{shopId}). Campaign scope uses the one shop CAMPAIGN_SHOP_ID; location scope lets the DM
// make several named shops. `stock[itemId]` missing = unlimited.

export const CAMPAIGN_SHOP_ID = 'main';

export interface ShopEntry { price: number; item: BagItem }
export interface Shop {
  id: string;
  name: string;
  open: boolean;
  items: Record<string, ShopEntry>;
  stock?: Record<string, number>;
  order?: number;
}

/** A shop's default price: the campaign's item price (Compendium economics), then PokéAPI's `cost`, else 0. */
export const defaultShopPrice = (itemId: string, itemEconomics: Record<string, { cost?: unknown }> | undefined, pokeApiCost?: unknown): number => {
  const econ = Number(itemEconomics?.[itemId]?.cost);
  if (itemEconomics?.[itemId] && Number.isFinite(econ) && econ >= 0) return Math.round(econ);
  const api = Number(pokeApiCost);
  return Number.isFinite(api) && api >= 0 ? Math.round(api) : 0;
};

/** What a shop pays: sell_percent of the buy price, rounded down (the games pay half). */
export const sellPriceOf = (price: number, sellPercent: number): number => Math.floor((Math.max(0, num(price)) * Math.max(0, num(sellPercent))) / 100);

export const stockOf = (shop: Pick<Shop, 'stock'>, itemId: string): number | null => {
  const v = shop.stock?.[itemId];
  return v === undefined || v === null ? null : Math.max(0, num(v));
};

/** The shops a player can use: open ones; campaign scope = only the campaign shop. */
export const visibleShops = (shops: Shop[], s: BagSettings): Shop[] =>
  shops.filter(sh => sh.open && (s.shop_scope === 'location' || sh.id === CAMPAIGN_SHOP_ID))
    .sort((a, b) => num(a.order) - num(b.order) || String(a.name).localeCompare(String(b.name)));

export const buyDelta = (entry: ShopEntry, itemId: string, qty: number): BagDelta => ({
  money: -Math.max(0, num(entry.price)) * qty,
  items: { [itemId]: { qty, item: plainItem({ ...entry.item, id: itemId, quantity: 1 }) } },
});

export const sellDelta = (item: BagItem, itemId: string, qty: number, unitPrice: number): BagDelta => ({
  money: unitPrice * qty,
  items: { [itemId]: { qty: -qty, item: plainItem({ ...item, id: itemId, quantity: 1 }) } },
});

// ---------------------------------------------------------------------------------------------
// Prize money (Bulbapedia "Prize money" > Game mechanics): Payout = Level × Base, where Base is the trainer class's base
// payout and Level is the level of the LAST Pokémon in the trainer's party (not the highest). Multi battles pay the
// sum of each trainer's payout. Trainer classes don't exist in the app yet, so the DM enters the base payout; the
// default 100 is the Gym Leader's base payout in Generations II and III (Bulbapedia's base payout table).

export const DEFAULT_BASE_PAYOUT = 100;

export const prizeMoney = (basePayout: number, lastPokemonLevel: number): number =>
  Math.max(0, Math.round(num(basePayout))) * Math.max(0, Math.round(num(lastPokemonLevel)));

/** Splits a payout as evenly as whole ₽ allow; the first players get the leftover ₽1s. */
export const splitPrize = (total: number, players: number): number[] => {
  const n = Math.max(0, Math.floor(players));
  if (!n) return [];
  const t = Math.max(0, Math.round(num(total)));
  const each = Math.floor(t / n);
  return Array.from({ length: n }, (_, i) => each + (i < t - each * n ? 1 : 0));
};

export interface PrizeOpponent { trainerId: string; name: string; lastLevel: number }
export interface BattlePrize { won: boolean; opponents: PrizeOpponent[]; playerTrainerIds: string[] }

type PrizeSession = { opponentTrainerIds?: string[]; playerTrainerIds?: string[]; opponentTeamIds?: string[] } | null | undefined;
type PrizeMon = { id: string; level?: unknown; current_hp?: unknown };
type PrizeTrainer = { id: string; name?: string; active_party?: (string | null)[] };

/**
 * After a trainer battle: did the players win (every opponent Pokémon that was in the battle fainted), and each
 * opponent trainer's last party Pokémon level (the formula's Level).
 */
export const battlePrizeOf = (session: PrizeSession, pokemon: PrizeMon[], trainers: PrizeTrainer[]): BattlePrize => {
  const opponentIds = session?.opponentTrainerIds || [];
  const team = (session?.opponentTeamIds || []).map(id => pokemon.find(p => p.id === id)).filter((p): p is PrizeMon => !!p);
  const won = opponentIds.length > 0 && team.length > 0 && team.every(p => num(p.current_hp) <= 0);
  const opponents = opponentIds.map(id => {
    const t = trainers.find(x => x.id === id);
    const party = (t?.active_party || []).filter((x): x is string => !!x);
    const last = pokemon.find(p => p.id === party[party.length - 1]);
    return { trainerId: id, name: t?.name || 'Trainer', lastLevel: Math.max(1, num(last?.level) || 1) };
  });
  return { won, opponents, playerTrainerIds: session?.playerTrainerIds || [] };
};

// ---------------------------------------------------------------------------------------------
// Player trading (player_trading)

/** The two sides of a gift: money and/or one item from the giver to the receiver. */
export const tradeDeltas = (money: number, itemId: string, qty: number, item?: BagItem): [BagDelta, BagDelta] => {
  const give: BagDelta = {};
  const get: BagDelta = {};
  if (money > 0) { give.money = -money; get.money = money; }
  if (itemId && qty > 0) {
    const snap = plainItem({ ...(item || { id: itemId, name: itemId }), id: itemId, quantity: 1 });
    give.items = { [itemId]: { qty: -qty, item: snap } };
    get.items = { [itemId]: { qty, item: snap } };
  }
  return [give, get];
};
