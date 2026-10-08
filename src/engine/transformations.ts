// Special transformations: Mega Evolution, Primal Reversion and the species-specific signature transformations
// (Necrozma's Ultra Burst; Ogerpon's and Terapagos's Terastallization). They are data: the official ones are generated
// from Pokémon Showdown into data/psPokedex.json (PS items.ts megaStone / isPrimalOrb, pokedex.ts requiredMove,
// battle-actions.ts canUltraBurst / terastallize), and a homebrew species lists its own in `transformations`.
// There is no general Tera / Z-Move / Dynamax mechanic (Kendon, DOCS/ps-audit/FIX_PLAN.md "Not in scope without Kendon").
import PS_POKEDEX from './data/psPokedex.json';
import { applyFormChange } from './formChange';
import { abilityIdOf, baseSpeciesOf, getPsForm, speciesIdOf } from './pokedex';
import { getPsItem, getPsMove, psMoveDetails, toPsId } from './psMoves';

export interface Transformation {
  /** mega: one per trainer per battle and needs a Key Stone; primal: automatic on switch-in; signature: a
   *  once-per-battle (per trainer) toggle of the species' own; item: the form it has while holding the item, from
   *  its first switch-in, before its ability starts (Zacian / Zamazenta-Crowned). */
  kind: 'mega' | 'primal' | 'signature' | 'item';
  /** Button text and, for signature ones, what is used up ('Ultra Burst', 'Terastallize'). */
  label: string;
  /** The species that can transform (PS id; for a homebrew species' own list, ignored). */
  species?: string;
  /** Held item it needs (Mega Stone, orb, mask, Ultranecrozium Z, or a homebrew item). */
  item?: string;
  /** Move it must know (Mega Rayquaza: Dragon Ascent). */
  move?: string;
  /** The form it becomes: a PS species id, or a homebrew species id (its data prefetched into form_stats). */
  into: string;
  /** Moves the form swaps (PS ids: Crowned Zacian's Iron Head -> Behemoth Blade). */
  moves?: Record<string, string>;
  /** A signature Terastallization's Tera type (Ogerpon: its mask's type; Terapagos: 'stellar'). */
  tera_type?: string;
}

const OFFICIAL = PS_POKEDEX.transformations as Transformation[];

/** Trainer inventory items that count as a Key Stone (the DM grants one). */
export const KEY_STONES = ['keystone', 'megaring', 'megabracelet', 'megacharm', 'megacuff', 'megapendant', 'megaglasses', 'megaanchor', 'megastickpin', 'megatiara', 'megaanklet', 'megaglove'];

/** Whether a trainer's inventory holds a Key Stone. */
export function hasKeyStone(inventory: Record<string, any> | undefined | null): boolean {
  return Object.entries(inventory || {}).some(([key, item]: [string, any]) =>
    (item?.quantity ?? 1) > 0 && KEY_STONES.includes(toPsId(item?.id || key)));
}

/** PS item id of a held item; PokéAPI's 'ultranecrozium-z--held' is PS 'ultranecroziumz'. */
const itemId = (id: unknown) => toPsId(id).replace(/held$/, '');
const heldItem = (c: any) => (c?.held_item_id && !c.held_item_consumed ? itemId(c.held_item_id) : '');
const knowsMove = (c: any, move: string) => Object.keys(c?.moves_details || {}).some(m => toPsId(m) === move)
  || (c?.moveset || []).some((m: any) => m && toPsId(m) === move);

/** Who the "one per battle" belongs to: the trainer (wild Pokémon share their side's). */
export const trainerKey = (c: any) => String(c?.owner_id && c.owner_id !== 'wild' ? c.owner_id : `wild-${c?.side || 'opponent'}`);
/** What a transformation uses up: Mega Evolution is one per trainer whatever the stone; each signature by its label. */
const usedKey = (t: Transformation) => (t.kind === 'mega' ? 'mega' : toPsId(t.label));

/** Every transformation `c` could do with its species, item and moves (used-up or not). */
export function transformationsOf(c: any): Transformation[] {
  const species = speciesIdOf(c);
  const base = baseSpeciesOf(species);
  const own: Transformation[] = Array.isArray(c?.transformations) ? c.transformations : [];
  const official = OFFICIAL.filter(t =>
    // PS canMegaEvo: item.megaStone[species.name] or [species.baseSpecies]; the others need the exact form
    t.species === species || (t.kind === 'mega' && t.species === base));
  const into = (t: Transformation) => toPsId(t.into);
  return [...own, ...official].filter(t =>
    into(t) !== species && into(t) !== toPsId(c?.species_id) &&
    (!t.item || heldItem(c) === itemId(t.item)) &&
    (!t.move || knowsMove(c, toPsId(t.move))));
}

/**
 * The transformation the action toggle offers `c` this turn, if any: mega needs a Key Stone (`has_key_stone`, set by
 * buildCombatants from the trainer's inventory) and is one per trainer per battle (PS runMegaEvo: every ally's
 * canMegaEvo = false); a signature one is once per trainer per battle (PS canUltraBurst / canTerastallize = null).
 * A Pokémon that already transformed this battle can't again.
 */
export function transformationOption(c: any, session: any): Transformation | undefined {
  if (!c || c.current_hp <= 0 || c.special_form) return undefined;
  const used: string[] = session?.transformations_used?.[trainerKey(c)] || [];
  return transformationsOf(c).find(t =>
    t.kind !== 'primal' && t.kind !== 'item' && !used.includes(usedKey(t)) && (t.kind !== 'mega' || c.has_key_stone));
}

/** Base HP -> max HP at `level` (the app's stat formula, 31 IVs). */
const hpAt = (base: number, level: number) => Math.floor(((2 * base + 31) * level) / 100) + level + 10;

/**
 * Moves `c` into the transformation's form (PS sim/pokemon.ts formeChange(speciesId, item, isPermanent = true)):
 * stats, types, ability and weight from PS pokedex data (a homebrew form: its prefetched form_stats), the HP change
 * kept as damage (PS updateMaxHp). Lasts the battle; BattleSetup's launchResetUpdates restores the base form.
 * Returns the log line.
 */
export function applyTransformation(c: any, t: Transformation): string {
  const ps = getPsForm(t.into);
  const prefetched = c.form_stats?.[t.into] || (ps && c.form_stats?.[ps.name.toLowerCase()]);
  const data = ps || prefetched;
  const name = c.name || c.species_id;
  const oldHpBase = c.base_stats?.hp;
  applyFormChange(c, {
    speciesId: ps ? ps.name.toLowerCase() : t.into,
    ...(data ? { stats: { ...data.base_stats }, types: [...(data.types || [])] } : {}),
    ...(ps ? { ability: abilityIdOf(ps.ability), weight: ps.weight } : prefetched?.ability_id ? { ability: prefetched.ability_id } : {}),
    ...(prefetched?.sprite_url ? { spriteUrl: prefetched.sprite_url } : {}),
    ...(!ps && prefetched?.weight ? { weight: prefetched.weight } : {}),
    ...(t.moves ? { moves: Object.fromEntries(Object.entries(t.moves).map(([from, to]) => [toPsId(from), { ...psMoveDetails(to), pp: getPsMove({ id: to })?.pp }])) } : {})
  });
  const newHpBase = c.base_stats?.hp;
  if (oldHpBase && newHpBase && newHpBase !== oldHpBase && c.max_hp) {
    const newMax = c.max_hp + hpAt(newHpBase, c.level || 50) - hpAt(oldHpBase, c.level || 50);
    c.current_hp = c.current_hp <= 0 ? 0 : Math.max(1, newMax - (c.max_hp - c.current_hp));
    c.max_hp = newMax;
  }
  c.special_form = t.kind === 'mega' ? 'mega' : toPsId(t.label);
  // PS terastallize: `pokemon.terastallized = type`; getTypes() is then just the Tera type (Stellar keeps its types);
  // the types before it still give STAB (getTypes(false, true))
  if (t.tera_type) {
    c.terastallized = t.tera_type.toLowerCase();
    c.tera_base_types = [...(c.types || [])];
    if (c.terastallized !== 'stellar') c.types = [c.terastallized];
  }
  const into = ps?.name || t.into;
  if (t.kind === 'mega') return `💎 ${name} has Mega Evolved into ${into}!`;
  if (t.kind === 'primal') return `🌋 ${name}'s Primal Reversion! It reverted to its primal form!`;
  if (t.kind === 'item') return `👑 ${name} holds its ${String(t.item || 'item').replace(/-/g, ' ')} and is ${into}!`;
  return `✨ ${name} used ${t.label} and became ${into}!`;
}

/** Records that `c`'s trainer used up this transformation (session.transformations_used, cleared by a new session). */
export function markTransformationUsed(session: any, c: any, t: Transformation) {
  if (t.kind === 'primal' || t.kind === 'item') return;
  const key = trainerKey(c);
  const used = { ...(session.transformations_used || {}) };
  used[key] = [...new Set([...(used[key] || []), usedKey(t)])];
  session.transformations_used = used;
}

/** Whether an item can't be taken from (or given to) `c`: PS onTakeItem (Mega Stones from their own species, Primal
 *  Orbs, masks, Ultranecrozium Z always), and an item a homebrew species' transformation needs. */
export function itemLockedTo(c: any, item: unknown): boolean {
  if (!item) return false;
  const id = itemId(item);
  const locked = getPsItem(id)?.takeLocked;
  if (locked === 'always') return true;
  const base = baseSpeciesOf(speciesIdOf(c?.form_base || c) || speciesIdOf(c));
  if (Array.isArray(locked) && locked.some(s => baseSpeciesOf(s) === base)) return true;
  return (Array.isArray(c?.transformations) ? c.transformations : []).some((t: Transformation) => t.item && itemId(t.item) === id);
}
