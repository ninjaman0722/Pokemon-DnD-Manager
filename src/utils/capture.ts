// What "Caught it" writes (OUTSIDE.md 5.1): the wild Pokémon becomes a real pokemon_instances record owned by the
// catcher's trainer, in the first free party slot, else the first free PC box slot. The catch roll itself stays the
// tabletop d20 DC (utils/catchFormula.ts; SHOWDOWN_REFERENCE "Deliberate differences").
import type { PCBox, PokemonInstance, Trainer } from '../schema';
import { isMajorStatus } from '../engine/rules/ruleHelpers';
import type { BagWrite } from '../hooks/useBagWriter';

/** Fields a battle or the battle setup puts on a Pokémon that a stored record doesn't keep. */
const BATTLE_ONLY = new Set([
  'id', 'side', 'initiative', 'moves_details', 'active_perks', 'custom_ability', 'has_key_stone', 'battle_state', '_meta',
  'original_ability_id', 'original_moves_details', 'original_stats', 'original_types', 'original_sprite', 'form_base',
  'once_rules_fired', 'illusion_active', 'just_switched_in', 'mimicked', 'pending_action', 'has_acted',
]);

/**
 * What happens to the caught Pokémon after the ball closes, per ball. Bulbapedia "Heal Ball": "If caught, the
 * Pokémon's HP, PP, and status are fully restored". Bulbapedia "Friend Ball": friendship "is set to 200 in
 * Generations II through VII, or 150 in Generation VIII onwards". Every other ball keeps the Pokémon as it was.
 */
const CAUGHT_EFFECTS: Record<string, { heal?: boolean; friendship?: number }> = {
  'heal-ball': { heal: true },
  'friend-ball': { friendship: 150 },
};

interface CaughtOptions {
  trainer: Pick<Trainer, 'id' | 'name' | 'campaign_id'>;
  ball: string;
  campaignId?: string;
  nickname?: string | null;
}

/**
 * The new pokemon_instances record for a wild Pokémon caught in battle. `wild` is the stored session copy, `live`
 * the combatant as it stands now (its HP and statuses). It keeps its HP and major status (only the Heal Ball heals),
 * loses volatiles, stat stages and every battle-only field, and records the ball, the catcher as OT and the nickname.
 */
export function caughtPokemonRecord(wild: Record<string, any>, live: Record<string, any> | undefined, opts: CaughtOptions): Omit<PokemonInstance, 'id'> {
  const now = { ...wild, ...(live ? { current_hp: live.current_hp, status_conditions: live.status_conditions } : {}) };
  const record: Record<string, any> = {};
  for (const [key, value] of Object.entries(now)) {
    if (value === undefined || BATTLE_ONLY.has(key)) continue;
    record[key] = value;
  }
  const effect = Object.hasOwn(CAUGHT_EFFECTS, opts.ball) ? CAUGHT_EFFECTS[opts.ball] : {};
  const maxHp = Math.max(1, Number(record.max_hp) || 1);
  const hp = Number(record.current_hp);
  record.current_hp = effect.heal ? maxHp : Math.min(maxHp, Math.max(0, Number.isFinite(hp) ? hp : maxHp));
  record.status_conditions = effect.heal ? [] : (record.status_conditions || []).filter((s: any) => isMajorStatus(s?.type ?? s));
  record.stat_stages = { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 };
  if (effect.friendship !== undefined) record.friendship = effect.friendship;
  record.owner_id = opts.trainer.id;
  record.campaign_id = opts.campaignId || opts.trainer.campaign_id;
  record.original_trainer = opts.trainer.name;
  record.pokeball = opts.ball;
  const nickname = (opts.nickname || '').trim();
  record.nickname = nickname || record.name || record.species_id;
  return JSON.parse(JSON.stringify(record)); // Firestore rejects undefined, even nested
}

const BOX_SIZE = 30;

/**
 * Where a newly caught Pokémon goes: the first free party slot (of 6), else the first free slot in the PC boxes in
 * order, else a new box. Returns the trainer update and where it landed.
 */
export function placeCaughtPokemon(trainer: Pick<Trainer, 'active_party' | 'pc_boxes'>, pokemonId: string):
  { updates: { active_party: string[] } | { pc_boxes: PCBox[] }; where: 'party' | string } {
  const party = (trainer.active_party || []).filter((id): id is string => !!id);
  if (party.length < 6) return { updates: { active_party: [...party, pokemonId] }, where: 'party' };
  const boxes: PCBox[] = structuredClone(trainer.pc_boxes || []);
  for (const box of boxes) {
    const slots = [...(box.pokemon || [])];
    while (slots.length < BOX_SIZE) slots.push(null);
    const free = slots.indexOf(null);
    if (free >= 0) {
      slots[free] = pokemonId;
      box.pokemon = slots;
      return { updates: { pc_boxes: boxes }, where: box.boxName };
    }
  }
  const boxName = `Box ${boxes.length + 1}`;
  boxes.push({ boxID: crypto.randomUUID(), boxName, pokemon: [pokemonId, ...Array(BOX_SIZE - 1).fill(null)] });
  return { updates: { pc_boxes: boxes }, where: boxName };
}

/** How many of an item a bag holds (keyed by item id; an entry's own id counts too). */
export const bagCount = (inventory: Record<string, any> | undefined, itemId: string): number => {
  const inv = inventory || {};
  const key = Object.keys(inv).find(k => k === itemId || inv[k]?.id === itemId);
  return key ? Math.max(0, Number(inv[key]?.quantity) || 0) : 0;
};

/** The bag after throwing one ball (OUTSIDE.md 5.3): a throw uses the ball up, caught or not. Null when there's none. */
export function spendBall(inventory: Record<string, any> | undefined, ball: string): Record<string, any> | null {
  const inv = structuredClone(inventory || {});
  const key = Object.keys(inv).find(k => k === ball || inv[k]?.id === ball);
  if (!key || !(Number(inv[key]?.quantity) > 0)) return null;
  inv[key] = { ...inv[key], quantity: Number(inv[key].quantity) - 1 };
  if (inv[key].quantity <= 0) delete inv[key];
  return inv;
}

/**
 * Throws one ball from the trainer's bag (caught or not, OUTSIDE.md 5.3) through the logged bag writer (a 'use'
 * entry in bag_log). False when the bag has none of that ball or the write was refused.
 */
export async function throwBall(trainer: Pick<Trainer, 'id' | 'inventory' | 'money'>, ball: string, write: BagWrite): Promise<boolean> {
  const inventory = spendBall(trainer.inventory, ball);
  if (!inventory) return false;
  return write(trainer, { inventory }, 'use', 'use');
}
