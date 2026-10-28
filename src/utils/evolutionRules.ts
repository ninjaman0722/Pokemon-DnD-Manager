// Evolution requirements from PokéAPI evolution_details (OUTSIDE.md section 4): which rows apply to this Pokémon's
// form, which form it evolves into, and whether each requirement is met, unmet, or one the DM confirms at the table
// (a trade, a location, Rage Fist used 20 times, a 50% split the table rolls: the app never rolls).
import { calcStat, natureInfoOf } from './pokemonUtils';
import { isOfficialSpecies } from '../engine/officialSpecies';
import { bagCount, caughtPokemonRecord } from './capture';

export interface EvoCondition {
  type: string;
  value: any;
  /** Extra numbers for the text (min_move_count with used_move). */
  count?: number;
}

/** One evolution path (one PokéAPI evolution_details row): its requirements, the form it gives, the form it needs. */
export interface EvoPath {
  conditions: EvoCondition[];
  /** The species id the Pokémon becomes on this path (PokéAPI evolved_pokemon_form, else the species' default). */
  into?: string;
  /** The form a Pokémon must be to take this path (PokéAPI required_pokemon_form); none = the species' default form. */
  requires?: string | null;
}

const name = (v: any): string | undefined => (v && typeof v === 'object' ? v.name : v) || undefined;

/** Triggers the app checks itself: level-up (the conditions on the row) and use-item (the item was used from the bag). */
const CHECKED_TRIGGERS = new Set(['level-up', 'use-item']);
/** Times the Trainer Manager's Time select offers (constants/trainer.ts); others (full-moon) the DM confirms. */
const APP_TIMES = new Set(['day', 'night', 'dusk']);

/** The requirements of one PokéAPI evolution_details row, every field PokéAPI has (none dropped). */
export function evolutionConditionsOf(d: any): EvoCondition[] {
  const c: EvoCondition[] = [];
  const add = (type: string, value: any, count?: number) => c.push(count === undefined ? { type, value } : { type, value, count });
  const trigger = name(d.trigger);
  if (trigger) add('trigger', trigger);
  if (d.min_level) add('min_level', d.min_level);
  if (name(d.item)) add('item', name(d.item));
  if (name(d.held_item)) add('held_item', name(d.held_item));
  if (d.time_of_day) add('time_of_day', d.time_of_day);
  if (name(d.known_move)) add('known_move', name(d.known_move));
  if (name(d.known_move_type)) add('known_move_type', name(d.known_move_type));
  if (name(d.location)) add('location', name(d.location));
  if (d.min_happiness) add('min_happiness', d.min_happiness);
  if (d.min_beauty) add('min_beauty', d.min_beauty);
  if (d.min_affection) add('min_affection', d.min_affection);
  if (d.needs_overworld_rain) add('needs_overworld_rain', true);
  if (name(d.party_species)) add('party_species', name(d.party_species));
  if (name(d.party_type)) add('party_type', name(d.party_type));
  if (d.relative_physical_stats !== null && d.relative_physical_stats !== undefined) add('relative_physical_stats', d.relative_physical_stats);
  if (d.turn_upside_down) add('turn_upside_down', true);
  if (name(d.trade_species)) add('trade_species', name(d.trade_species));
  if (d.gender === 1) add('gender', 'Female');
  if (d.gender === 2) add('gender', 'Male');
  if (name(d.used_move)) add('used_move', name(d.used_move), Number(d.min_move_count) || undefined);
  if (d.min_steps) add('min_steps', d.min_steps);
  if (d.min_damage_taken) add('min_damage_taken', d.min_damage_taken);
  if (d.needs_multiplayer) add('needs_multiplayer', true);
  if (Array.isArray(d.allowed_natures) && d.allowed_natures.length) add('allowed_natures', d.allowed_natures.map(name).filter(Boolean));
  if (name(d.region)) add('region', name(d.region));
  const chance = Number(d.condition_expression?.percentage_chance);
  if (chance > 0 && chance < 100) add('chance', chance);
  return c;
}

/**
 * The paths PokéAPI gives for one evolution (all its evolution_details rows). Rows marked is_default (the current
 * games' method) replace the older games' rows when there are any (Leafeon: the Leaf Stone, not the mossy rocks).
 */
export function evolutionPathsOf(details: any[]): EvoPath[] {
  const rows = details.some(d => d?.is_default) ? details.filter(d => d?.is_default) : details;
  return rows.map(d => {
    const conditions = evolutionConditionsOf(d);
    const into = name(d.evolved_pokemon_form);
    const requires = name(d.required_pokemon_form) ?? null;
    // A cosmetic form (Burmy's cloak, Shellos's sea, Vivillon's pattern) is a PokéAPI pokemon-form, not a species row the
    // app stores: the species' default form takes the path and the DM confirms which look it has; it evolves into the
    // species' default form unless the evolved form is itself a species row (Wormadam's cloaks are).
    if (requires && !isOfficialSpecies(requires)) conditions.push({ type: 'form', value: requires });
    return { conditions, into: into && isOfficialSpecies(into) ? into : undefined, requires: requires && isOfficialSpecies(requires) ? requires : null };
  });
}

/** Whether a path is for this form: its required form, or (none) the species' default form only (OUTSIDE.md 4.2). */
export const pathFitsForm = (path: EvoPath, speciesId: string, defaultForm: string): boolean =>
  (path.requires || defaultForm) === speciesId;

export type ConditionState = 'met' | 'unmet' | 'dm';

/** What the sheet knows about the Pokémon and the table (Trainer Manager's time and weather). */
interface EvoContext {
  pokemon: {
    level?: number; used_items?: string[]; held_item_id?: string | null; friendship?: number; moveset?: (string | null)[];
    learned_moves?: string[]; gender?: string; nature?: string; stat_nature?: string | null; base_stats?: Record<string, number>;
  };
  timeOfDay?: string;
  weather?: string;
  /** Item ids in the trainer's bag: a use-item evolution's item is there to be used when it evolves (OUTSIDE.md 4.5). */
  bag?: string[];
}

/**
 * Whether a requirement holds now. 'dm' = the table knows, not the app: a trade, a location, an unmodelled trigger,
 * Rage Fist used 20 times, steps walked, a chance split (the table rolls: the app never rolls). The DM confirms it.
 */
export function conditionState(c: EvoCondition, ctx: EvoContext): ConditionState {
  const p = ctx.pokemon;
  const slug = (v: any) => String(v ?? '').toLowerCase().replace(/\s+/g, '-');
  switch (c.type) {
    case 'trigger': return CHECKED_TRIGGERS.has(slug(c.value)) ? 'met' : 'dm';
    case 'min_level': return Number(p.level) >= Number(c.value) ? 'met' : 'unmet';
    // The item is in the bag (used up only when it evolves), or was used on it before (records from older versions)
    case 'item': return (ctx.bag || []).includes(slug(c.value)) || (p.used_items || []).includes(slug(c.value)) ? 'met' : 'unmet';
    case 'held_item': return p.held_item_id === slug(c.value) ? 'met' : 'unmet';
    case 'min_happiness': return Number(p.friendship || 0) >= Number(c.value) ? 'met' : 'unmet';
    case 'known_move': return [...(p.moveset || []), ...(p.learned_moves || [])].includes(slug(c.value)) ? 'met' : 'unmet';
    case 'gender': return p.gender === c.value ? 'met' : 'unmet';
    case 'time_of_day': return APP_TIMES.has(c.value) ? (ctx.timeOfDay === c.value ? 'met' : 'unmet') : 'dm';
    case 'needs_overworld_rain': return ctx.weather === 'rain' ? 'met' : 'unmet';
    case 'allowed_natures': return (c.value as string[]).includes(slug(p.nature)) ? 'met' : 'unmet';
    case 'relative_physical_stats': {
      // Tyrogue: Attack vs Defense at its level and nature (the app's one stat formula)
      const b = p.base_stats;
      if (!b) return 'dm';
      const info = natureInfoOf(p.stat_nature || p.nature);
      const stat = (s: string) => calcStat(b[s], Number(p.level) || 1, info.up === s ? 1.1 : info.down === s ? 0.9 : 1);
      const cmp = Math.sign(stat('attack') - stat('defense'));
      return cmp === Number(c.value) ? 'met' : 'unmet';
    }
    default: return 'dm';
  }
}

const label = (v: any) => String(v ?? '').split(/[-\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

/** Requirement text, sentence case (SYSTEM.md §4). DM-confirmed ones are phrased as what the table checks. */
export function conditionText(c: EvoCondition): string {
  const v = typeof c.value === 'string' ? label(c.value) : c.value;
  switch (c.type) {
    case 'trigger': {
      const t = String(c.value).replace(/\s+/g, '-');
      const text: Record<string, string> = {
        'level-up': 'Levels up', 'use-item': 'Item used on it', trade: 'Traded', shed: 'Sheds its shell (a free party slot and a Poké Ball)',
        'use-move': 'Uses the move below', 'three-defeated-bisharp': 'Defeated 3 Bisharp that hold a Leader\'s Crest',
        'gimmighoul-coins': 'The trainer has 999 Gimmighoul Coins', 'take-damage': 'Took the damage below, then walked under the arch',
        'tower-of-darkness': 'Cleared the Tower of Darkness', 'tower-of-waters': 'Cleared the Tower of Waters', spin: 'Spun around while holding a Sweet',
        'three-critical-hits': 'Landed 3 critical hits in one battle', 'recoil-damage': 'Took the recoil damage below without fainting',
        'agile-style-move': 'Used the move below in Agile Style', 'strong-style-move': 'Used the move below in Strong Style',
        'meltan-candies': 'Fed 400 Meltan Candies (Pokémon GO)', 'in-battle-level-up': 'Levels up in battle (Maushold)',
        'other': 'A special condition (see below)',
      };
      return text[t] || `Trigger: ${label(t)}`;
    }
    case 'min_level': return `Level ${v} or higher`;
    case 'item': return `Use ${v}`;
    case 'held_item': return `Holding ${v}`;
    case 'time_of_day': return c.value === 'full-moon' ? 'Under a full moon' : `Time of day: ${v}`;
    case 'known_move': return `Knows ${v}`;
    case 'known_move_type': return `Knows a ${v}-type move`;
    case 'location': return `At ${v}`;
    case 'min_happiness': return `Friendship ${v} or higher`;
    case 'min_beauty': return `Beauty ${v} or higher`;
    case 'min_affection': return `Affection ${v} or higher`;
    case 'needs_overworld_rain': return 'Raining';
    case 'party_species': return `${v} in the party`;
    case 'party_type': return `A ${v}-type in the party`;
    case 'relative_physical_stats': return c.value === 1 ? 'Attack > Defense' : c.value === -1 ? 'Attack < Defense' : 'Attack = Defense';
    case 'turn_upside_down': return 'Turn the device upside down';
    case 'trade_species': return `Traded for ${v}`;
    case 'gender': return `Gender: ${v}`;
    case 'used_move': return c.count ? `Used ${v} ${c.count} times` : `Used ${v}`;
    case 'min_steps': return `Walked ${Number(c.value).toLocaleString('en-US')} steps (Let's Go)`;
    case 'min_damage_taken': return `Took ${v} or more damage`;
    case 'needs_multiplayer': return 'Union Circle (with other players)';
    case 'allowed_natures': return `Nature: ${(c.value as string[]).map(label).join(', ')}`;
    case 'region': return `In the ${v} region`;
    case 'chance': return `${c.value}% chance (the table rolls)`;
    case 'form': return `It is the ${label(c.value)} form`;
    default: return label(c.type);
  }
}

/** A path's requirements with their state; `ready` when none is unmet (DM ones still need ticking). */
export function evaluatePath(path: EvoPath, ctx: EvoContext) {
  const shown = path.conditions.filter(c => !(c.type === 'trigger' && CHECKED_TRIGGERS.has(String(c.value).replace(/\s+/g, '-'))));
  const rows = shown.map(c => ({ ...c, state: conditionState(c, ctx), text: conditionText(c) }));
  return { rows, possible: rows.every(r => r.state !== 'unmet'), needsDm: rows.some(r => r.state === 'dm') };
}

type AbilityEntry = { name: string; is_hidden?: boolean; slot?: number };

/** An ability's PokéAPI slot (1, 2, 3 = hidden); entries saved before slots were stored count their regular abilities in order. */
function slotOf(list: AbilityEntry[] = [], abilityId?: string): number | undefined {
  const entry = list.find(a => a?.name === abilityId);
  if (!entry) return undefined;
  if (entry.slot) return entry.slot;
  if (entry.is_hidden) return 3;
  return list.filter(a => !a.is_hidden).indexOf(entry) + 1;
}

/**
 * The evolved species' ability in the same PokéAPI slot (OUTSIDE.md 8.1; Bulbapedia "Ability": the slot follows the
 * Pokémon, and slot 2 becomes slot 1 when the evolution has only one regular ability). Not by list position: Eevee
 * [run-away 1, adaptability 2, anticipation 3] -> Vaporeon [water-absorb 1, hydration 3] keeps Adaptability's slot 2,
 * which Vaporeon lacks, so it gets Water Absorb, not its Hidden Ability.
 */
export function sameAbilitySlot(pokemon: { ability_id?: string; available_abilities?: AbilityEntry[] }, evolved: { ability_id?: string; available_abilities?: AbilityEntry[] }): string {
  const slot = slotOf(pokemon.available_abilities, pokemon.ability_id);
  const list = evolved.available_abilities || [];
  const inSlot = (n: number) => list.find(a => slotOf(list, a.name) === n)?.name;
  return (slot && inSlot(slot)) || inSlot(1) || evolved.ability_id || list[0]?.name || '';
}

/**
 * PokéAPI's `shed` trigger (Nincada -> Shedinja): the species never replaces the Pokémon; it appears beside another
 * evolution (OUTSIDE.md 4.4). Bulbapedia "Shedinja (Pokémon)": it appears "only when Nincada evolves into Ninjask ...
 * if the player has an empty slot in their party and an extra Poké Ball on hand. Note that the Poké Ball has to be a
 * regular Poké Ball." True when every path of the option is a shed path.
 */
export const isShedOption = (opt: { conditions?: EvoCondition[][] }): boolean =>
  (opt.conditions || []).length > 0 &&
  (opt.conditions || []).every(set => set.some(c => c.type === 'trigger' && String(c.value).replace(/\s+/g, '-') === 'shed'));

/** The ball a shed evolution uses up (Bulbapedia "Shedinja (Pokémon)": "a basic Poké Ball ... is removed from the Bag"). */
export const SHED_BALL = 'poke-ball';

/** Whether the trainer has room for a shed Pokémon: a free party slot (of 6) and a regular Poké Ball in the bag. */
export function shedRoom(trainer?: { active_party?: (string | null)[]; inventory?: Record<string, any> } | null): { ok: boolean; why?: string } {
  if (!trainer) return { ok: false, why: 'no trainer' };
  if ((trainer.active_party || []).filter(Boolean).length >= 6) return { ok: false, why: 'the party is full' };
  if (bagCount(trainer.inventory, SHED_BALL) < 1) return { ok: false, why: 'there is no Poké Ball in the bag' };
  return { ok: true };
}

/**
 * The new record for the shed Pokémon (Shedinja). Bulbapedia "Shedinja (Pokémon)": it inherits the evolving
 * Pokémon's personality value (nature), Shininess and original Trainer, gets no nickname, and "From Generation V
 * onward, Shedinja starts with the moves Nincada knew prior to Evolution". It goes in a regular Poké Ball.
 * `shed` is the species data (fetchPokemonData), `before` the Pokémon as it was before evolving.
 */
export function shedRecord(before: Record<string, any>, shed: Record<string, any>, trainer: { id: string; name: string; campaign_id?: string }) {
  const record = caughtPokemonRecord({
    ...shed,
    level: before.level,
    nature: before.nature,
    ...(before.stat_nature ? { stat_nature: before.stat_nature } : {}),
    is_shiny: !!before.is_shiny,
    moveset: (before.moveset || []).filter(Boolean),
    learned_moves: [...new Set([...(before.learned_moves || []), ...(before.moveset || []).filter(Boolean)])],
    held_item_id: null,
    status_conditions: [],
    used_items: [],
  }, undefined, { trainer: { ...trainer, campaign_id: trainer.campaign_id || before.campaign_id }, ball: SHED_BALL, campaignId: before.campaign_id });
  record.current_hp = record.max_hp;
  record.original_trainer = before.original_trainer || trainer.name;
  return record;
}

/**
 * What evolving along a path uses up (OUTSIDE.md 4.5): its evolution item, one from the bag (or the old used_items
 * record), and a held item it needed. Nothing is used up unless it evolves. Bulbapedia "Methods of Evolution": an item
 * used on a Pokémon "consumes the item"; a Pokémon that evolves while holding a specific Evolution item, by level-up
 * or trade, "the item disappears upon completion of the Evolution; the item is not consumed if the Evolution is
 * cancelled".
 */
export function evolutionCosts(conditions: EvoCondition[], ctx: EvoContext): { consumedItems: Record<string, number>; updates: { used_items?: string[]; held_item_id?: null } } {
  const slug = (v: any) => String(v ?? '').toLowerCase().replace(/\s+/g, '-');
  const consumedItems: Record<string, number> = {};
  const updates: { used_items?: string[]; held_item_id?: null } = {};
  for (const c of conditions) {
    if (c.type === 'item') {
      const id = slug(c.value);
      const used = ctx.pokemon.used_items || [];
      if (used.includes(id)) { const i = used.indexOf(id); updates.used_items = [...used.slice(0, i), ...used.slice(i + 1)]; }
      else if ((ctx.bag || []).includes(id)) consumedItems[id] = (consumedItems[id] || 0) + 1;
    }
    if (c.type === 'held_item' && ctx.pokemon.held_item_id === slug(c.value)) updates.held_item_id = null;
  }
  return { consumedItems, updates };
}

/** Whether `itemId` is the use-item of any of these evolution options (the bag refuses a stone that can't do anything). */
export const evolvesWithItem = (options: { conditions?: EvoCondition[][] }[], itemId: string): boolean =>
  options.some(o => !isShedOption(o) && (o.conditions || []).some(set => set.some(c => c.type === 'item' && String(c.value).toLowerCase().replace(/\s+/g, '-') === itemId)));

/**
 * Whether a level-up evolution is ready after a level gain (the level-up dialog's evolution offer). In the games the
 * level-up trigger is checked when the Pokémon levels up (Bulbapedia "Evolution" > "Level up"), so only paths with
 * PokéAPI's `level-up` trigger count, and only when every requirement is met (one the DM confirms, such as a location,
 * stays with the Evolve button).
 */
export const levelUpEvolutionReady = (options: { conditions?: EvoCondition[][] }[], ctx: EvoContext): boolean =>
  options.filter(o => !isShedOption(o)).some(o => (o.conditions || []).some(conditions =>
    conditions.some(c => c.type === 'trigger' && String(c.value).replace(/\s+/g, '-') === 'level-up') &&
    (() => { const r = evaluatePath({ conditions } as EvoPath, ctx); return r.possible && !r.needsDm; })()));
