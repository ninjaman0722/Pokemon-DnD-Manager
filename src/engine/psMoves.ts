// Official move mechanics from Pokémon Showdown (src/engine/data/psMoves.json, built by `npm run build:ps-data`).
import psMovesJson from './data/psMoves.json';
import psItemsJson from './data/psItems.json';
import { campaignRegistry } from './data/registry';

/** The mechanics fields scripts/build-ps-data.mjs keeps from PS data/moves.ts. */
export interface PsMove {
  name?: string;
  type?: string;
  category?: string;
  basePower?: number;
  accuracyValue?: number;
  pp?: number;
  priority?: number;
  flags: string[];
  critRatio?: number;
  willCrit?: boolean;
  multihit?: number | number[];
  recoil?: [number, number];
  drain?: [number, number];
  heal?: [number, number];
  hasCrashDamage?: boolean;
  struggleRecoil?: boolean;
  target: string;
  status?: string;
  volatileStatus?: string;
  boosts?: Record<string, number>;
  self?: PsEffect;
  selfBoost?: { boosts: Record<string, number> };
  secondaries?: PsEffect[];
  hasSecondary?: boolean;
  ignoreImmunity?: boolean | Record<string, boolean>;
  breaksProtect?: boolean;
  thawsTarget?: boolean;
  ohko?: boolean | string;
  accuracy?: true;
  ignoreEvasion?: boolean;
  weather?: string;
  terrain?: string;
  pseudoWeather?: string;
  sideCondition?: string;
  sleepUsable?: boolean;
  stallingMove?: boolean;
  isNonstandard?: string;
}
export interface PsEffect {
  chance?: number;
  status?: string;
  volatileStatus?: string;
  boosts?: Record<string, number>;
  self?: PsEffect;
}

const PS_MOVES = psMovesJson as unknown as Record<string, PsMove>;

/** PS item data (src/engine/data/psItems.json): Fling's power and effect, isBerry. */
export interface PsItem {
  fling?: { basePower: number; status?: string; volatileStatus?: string; effect?: boolean };
  isBerry?: boolean;
  /** Mega Stone: base species -> Mega form (PS ids) */
  megaStone?: Record<string, string>;
  /** PS onTakeItem: 'always' = can't be removed; species ids = not from (or to) those species */
  takeLocked?: 'always' | string[];
  isPrimalOrb?: boolean;
}
const PS_ITEMS = psItemsJson as unknown as Record<string, PsItem>;

/** A campaign item's Fling power / effect, berry flag and take lock (the Item editor's Battle data), in PS's shape;
 *  useHomebrewSync fills it, by registryKey. getPsItem lays it over PS's own entry (a partial override). */
export const CustomItemData: Record<string, PsItem> = campaignRegistry({});

/** The PS data of an item by id ('king-s-rock' / "King's Rock" -> kingsrock), with a campaign item's own fields laid
 *  over it; undefined if neither has any. */
export const getPsItem = (id: unknown): PsItem | undefined => {
  const psId = toPsId(id);
  const ps = PS_ITEMS[psId];
  // By registry key, or by PS id ('ironplum' from transformations' itemId) among the campaign's few items
  const key = typeof id === 'string' && id && Object.hasOwn(CustomItemData, id) ? id : Object.keys(CustomItemData).find(k => toPsId(k) === psId);
  const custom = key !== undefined ? CustomItemData[key] : undefined;
  return custom ? { ...ps, ...custom } : ps;
};

/** PS item.isBerry (a campaign item's Berry box, via getPsItem); a homebrew item also counts when its id ends in 'berry'. */
export const isBerryItem = (id: unknown): boolean => !!getPsItem(id)?.isBerry || /berry$/i.test(String(id ?? ''));

/** PS toID: our ids ('close-combat', "King's Shield", 'u_turn') -> PS ids ('closecombat', 'kingsshield', 'uturn'). */
export const toPsId = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Every PS move name we have (Metronome's pool, filtered by flags). */
export const allPsMoveNames = (): string[] => Object.values(PS_MOVES).filter(m => !m.isNonstandard && m.name).map(m => m.name!);

/** A move the Pokémon doesn't know, as moves_details would hold it, from PS data (Metronome / Copycat calls: any move,
 *  so PokéAPI's can't be prefetched and the engine resolves synchronously; a known move's PokéAPI details win). */
export function psMoveDetails(name: string): Record<string, any> {
  const ps = PS_MOVES[toPsId(name)];
  if (!ps) return { name, type: 'normal', category: 'status', power: 0, accuracy: null };
  return { name: ps.name || name, type: String(ps.type || 'normal').toLowerCase(), category: String(ps.category || 'status').toLowerCase(), power: ps.basePower || 0, accuracy: ps.accuracyValue ?? null };
}

/** The PS data of an official move (by id, else name); undefined for homebrew moves and unknown names. */
export function getPsMove(move: any): PsMove | undefined {
  if (!move || move.custom) return undefined;
  if (typeof move === 'string') return PS_MOVES[toPsId(move)];
  return PS_MOVES[toPsId(move.id)] || PS_MOVES[toPsId(move.name)];
}

/** Whether a status move still checks type immunity: PS `ignoreImmunity: false` (thunderwave; status moves otherwise
 *  ignore it, sim/dex-moves.ts). A homebrew move sets its own `ignoreImmunity: false` (Move editor). */
export function checksTypeImmunity(move: any, name?: string): boolean {
  if (move?.ignoreImmunity === false) return true;
  if (move?.custom) return false;
  return (move?.ps ?? getPsMove(move?.id || move?.name ? move : name))?.ignoreImmunity === false;
}

/** The fields withShowdownData lays over an official move. */
interface ShowdownFields {
  priority?: number;
  flags?: string[];
  critRatio?: number;
  willCrit?: boolean;
  ps?: PsMove;
}

/**
 * An official move with Showdown's data filling what PokéAPI lacks (DOCS/SHOWDOWN_REFERENCE.md "Data source rule"):
 * flags, crit ratio / always-crit and (under `ps`) the effect fields the translator turns into rules. Names, text,
 * type, power, accuracy, PP and priority stay as loaded (PokéAPI; `npm run check:ps-data` cross-checks them against
 * PS); PS priority only fills a move that has none. Homebrew moves (`custom: true`) keep their own fields. Safe to call twice.
 */
export function withShowdownData<T extends Record<string, any>>(move: T): T & ShowdownFields {
  const ps = getPsMove(move);
  if (!ps) return move;
  return {
    ...move,
    priority: move.priority ?? ps.priority ?? 0,
    flags: ps.flags,
    critRatio: move.critRatio ?? ps.critRatio,
    willCrit: move.willCrit ?? ps.willCrit,
    ps
  };
}
