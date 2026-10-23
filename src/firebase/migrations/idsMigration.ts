// The one-time, versioned migrations of a campaign's saved data (DOCS/homebrew/IDS_PLAN.md, "The migration").
//
// Version 2 (names -> ids): campaign data before it keyed homebrew docs by their slugged name and referenced every
// entry by name. Each homebrew doc gets a stable id ('hb-<auto id>', or the official id when the doc overrides an
// official entry), then every reference in the campaign is rewritten to that id.
// Version 3 (dex numbers -> species ids): Pokémon stored PokéAPI's number as `species_id` ('26', '10100'); it becomes
// the species id ('raichu', 'raichu-alola'), the form the stored name / types show, with the number kept as the
// `dex_number` label. Official species named by name elsewhere (evolutions, transformations, rule params) get their id.
// Version 4 (policy keys): campaign policy maps keyed by a homebrew entry's slugged name are keyed by its id.
// Version 5 (official spellings -> slugs): official moves, abilities, items and types referenced by an old spelling
// ('Thunderbolt', 'Static', 'Leftovers') become their PokéAPI slug, through the same reference walk as version 2.
// Version 6 (the last comma lists): rule params that were free-text comma lists ('Grass Pledge, Water Pledge',
// 'Sun,Rain', 'Reflect, Light Screen') are id lists; each name becomes its homebrew id or official id.
// This module is the ONLY code that resolves the legacy shapes; nothing else reads them.
//
// Safe to re-run after a crash: the legacy-doc -> id map is saved on the campaign doc before any other write and is
// reused by a re-run, every rewrite maps an id to itself, and each version is bumped only after its writes landed.
import { registryKey, officialEntry } from '../../engine/data/registry';
import { AbilityMechanics } from '../../engine/data/abilities';
import { ItemMechanics } from '../../engine/data/items';
import { StatusMechanics } from '../../engine/data/statuses';
import { WeatherMechanics, TerrainMechanics, RoomMechanics, HazardMechanics, SideConditionMechanics } from '../../engine/data/fields';
import { TypeEffectiveness } from '../../engine/TypeDictionary';
import { TrainerSkillMechanics } from '../../engine/data/skills';
import { MoveMechanics } from '../../engine/data/MoveMechanics';
import { getPsItem, getPsMove } from '../../engine/psMoves';
import { statusId } from '../../engine/rules/ruleHelpers';
import { EVENTS, CONDITIONS, ACTIONS, type RefKind } from '../../engine/rules/RuleDictionary';
import { isHomebrewId } from '../../utils/slug';
import { dexNumberOf, isOfficialSpecies, officialFormsOf, officialSpeciesId, officialTypesOf, speciesIdOfNumber } from '../../engine/officialSpecies';
import type { CustomKind } from '../db';

/** Campaign data shape version: 1 (or missing) = names, 2 = ids, 3 = species ids instead of dex numbers,
 *  4 = campaign policy maps keyed by id, 5 = official moves / abilities / items / types stored as their slug,
 *  6 = every list rule param (call_forward, combo_move, ignore_weather, remove_hazards...) is an id list. */
export const DATA_VERSION = 6;

export const CUSTOM_KINDS: CustomKind[] = ['pokemon', 'items', 'moves', 'abilities', 'types', 'conditions', 'environments', 'hazards', 'skills', 'side_conditions'];

/** What the migration reads: the campaign doc, its custom_* docs (with their doc ids), trainers, Pokémon, session. */
export interface CampaignSnapshot {
  campaignId: string;
  campaign: Record<string, any>;
  custom: Partial<Record<CustomKind, { docId: string; data: Record<string, any> }[]>>;
  trainers: Record<string, any>[];
  pokemon: Record<string, any>[];
  session?: Record<string, any> | null;
}

/** One Firestore write; `path` is the doc path segments. */
export type WriteOp = { op: 'set' | 'update'; path: string[]; data: Record<string, any> } | { op: 'delete'; path: string[] };

export interface MigrationIO {
  read(): Promise<CampaignSnapshot>;
  /** Commits the ops atomically (one batch). */
  commit(ops: WriteOp[]): Promise<void>;
  /** A new Firestore auto-id for a doc of this kind. */
  newId(kind: CustomKind): string;
}

export interface MigrationSummary {
  /** true when the campaign was already on DATA_VERSION (nothing written) */
  alreadyCurrent: boolean;
  /** custom docs given a new id */
  renamedDocs: number;
  /** Pokémon, trainers and sessions rewritten */
  updatedDocs: number;
  /** references that match no homebrew entry and no known official one ("kind: value (where)") */
  unresolved: string[];
  /** Pokémon left untouched because the DM can't write them (owner is not one of the campaign's trainers) */
  skipped: string[];
  /** Pokémon (instances and battle opponents) whose dex number became a species id (version 3) */
  speciesRewritten: number;
  /** official references stored in an old spelling ('Thunderbolt') that became their id (version 5) */
  spellingsRewritten: number;
  /** things the DM may want to look at that are not errors ("metronome: one ban became a move ban and an item ban") */
  notes: string[];
}

const REF_TO_CUSTOM: Record<RefKind, CustomKind> = {
  status: 'conditions', weather: 'environments', terrain: 'environments', room: 'environments', side_condition: 'side_conditions',
  hazard: 'hazards', item: 'items', ability: 'abilities', type: 'types', species: 'pokemon', move: 'moves', skill: 'skills',
};

// rule / condition / action id -> parameter id -> the custom kind it names (and whether it holds a list of ids);
// `kindBy` = the kind follows another parameter (extend_field_duration's Field)
type RefParam = { kind: CustomKind; multiple: boolean; kindBy?: { field: string; kinds: Record<string, RefKind> } };
const REF_PARAMS = new Map<string, Map<string, RefParam>>();
for (const def of [...EVENTS, ...CONDITIONS, ...ACTIONS] as { id: string; parameters?: { id: string; type: string; ref_kind?: RefKind; multiple?: boolean; ref_kind_by?: RefParam['kindBy'] }[] }[]) {
  for (const p of def.parameters || []) {
    if (p.type !== 'ref' || !p.ref_kind) continue;
    const params = REF_PARAMS.get(def.id) ?? REF_PARAMS.set(def.id, new Map()).get(def.id)!;
    params.set(p.id, { kind: REF_TO_CUSTOM[p.ref_kind], multiple: !!p.multiple, kindBy: p.ref_kind_by });
  }
}
/** A multi-ref param's stored value as a list: the old comma-separated string ('Burned, Paralyzed') is split. */
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map(s => s.trim()).filter(Boolean) : []);

const OFFICIAL_REGISTRIES: Partial<Record<CustomKind, Record<string, unknown>[]>> = {
  abilities: [AbilityMechanics], items: [ItemMechanics], conditions: [StatusMechanics], types: [TypeEffectiveness],
  environments: [WeatherMechanics, TerrainMechanics, RoomMechanics], hazards: [HazardMechanics],
  side_conditions: [SideConditionMechanics], skills: [TrainerSkillMechanics], moves: [MoveMechanics],
};
// Built-in names the engine knows but keeps in no registry (status spellings, field "none" values)
const KNOWN_WORDS = new Set(['none', 'clear', 'major', 'all', 'any', 'burn', 'burned', 'paralysis', 'paralyzed', 'poison', 'poisoned', 'badly-poison', 'badly-poisoned', 'toxic', 'sleep', 'asleep', 'freeze', 'frozen', 'confusion', 'confused', 'flinch']);

/** The official id a legacy name stands for (undefined when it names no official entry this module can see). */
export function officialIdOf(kind: CustomKind, name: unknown): string | undefined {
  const key = registryKey(name);
  if (!key) return undefined;
  for (const reg of OFFICIAL_REGISTRIES[kind] || []) {
    if (officialEntry(reg, key) !== undefined) return key;
    if (kind === 'conditions' && officialEntry(reg, statusId(String(name))) !== undefined) return statusId(String(name));
  }
  if (kind === 'moves' && getPsMove(String(name))) return key;
  return undefined;
}
// Kinds whose full official list is not in the app (PokéAPI): an unknown name there is not reported
const OPEN_KINDS = new Set<CustomKind>(['moves', 'items', 'types', 'pokemon']);

/** legacy doc id -> new id, per kind: the saved map first (a re-run), then a new id for each doc still unmapped. */
export function assignIds(snap: CampaignSnapshot, newId: (kind: CustomKind) => string) {
  const saved: Record<string, Record<string, string>> = snap.campaign.migration_ids || {};
  const ids: Record<string, Record<string, string>> = {};
  let fresh = false;
  for (const kind of CUSTOM_KINDS) {
    ids[kind] = { ...(saved[kind] || {}) };
    for (const { docId, data } of snap.custom[kind] || []) {
      if (isHomebrewId(docId) || ids[kind][docId] !== undefined) continue;
      const official = officialIdOf(kind, data.name) ?? officialIdOf(kind, docId);
      ids[kind][docId] = official ?? `hb-${newId(kind).toLowerCase()}`;
      fresh = true;
    }
  }
  return { ids, fresh };
}

/** Rewrites every entity-naming parameter (the RuleDictionary `ref` params) of a rule list through `ref`; a
 *  multi-ref param becomes a list of ids (version 5 turns the old comma strings into lists). */
const mapRuleRefs = (list: any, ref: (kind: CustomKind, value: any) => any) => Array.isArray(list) ? list.map((rule: any) => {
  const part = (p: any) => {
    const kinds = p && REF_PARAMS.get(p.id);
    if (!kinds || !p.parameters) return p;
    const parameters = { ...p.parameters };
    for (const [param, { kind: base, multiple, kindBy }] of kinds) {
      if (!(param in parameters)) continue;
      const by = kindBy && kindBy.kinds[parameters[kindBy.field]];
      const kind = by ? REF_TO_CUSTOM[by] : base;
      parameters[param] = multiple ? listOf(parameters[param]).map(v => ref(kind, v)) : ref(kind, parameters[param]);
    }
    return { ...p, parameters };
  };
  return { ...rule, event: part(rule?.event), conditions: (rule?.conditions || []).map(part), actions: (rule?.actions || []).map(part) };
}) : list;

type RefFn = (kind: CustomKind, value: any, where: string) => any;

/**
 * Rewrites every stored reference of a campaign through `ref` (pure): custom docs (rule params by the RuleDictionary
 * `ref` kinds, species learnsets / abilities / types / evolutions / transformations, move types, type matchups),
 * Pokémon instances (with their battle state), trainers' bags and perks, the battle session. `docIdOf` gives a custom
 * doc its new id (version 2); a doc whose id changes is written under it and the old one deleted. Shared by every
 * version that rewrites references, so each one reaches the same fields (IDS_PLAN rows 3-42).
 */
function rewriteReferences(snap: CampaignSnapshot, ref: RefFn, docIdOf: (kind: CustomKind, docId: string) => string = (_k, d) => d) {
  const refs = (kind: CustomKind, list: any, where: string) => (Array.isArray(list) ? list.map(v => ref(kind, v, where)) : list);
  const rules = (list: any, where: string) => mapRuleRefs(list, (kind, value) => ref(kind, value, where));
  const keyed = (obj: any, kind: CustomKind, where: string) => (obj && typeof obj === 'object' && !Array.isArray(obj)
    ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [ref(kind, k, where), v])) : obj);

  const transformations = (list: any, where: string) => Array.isArray(list)
    ? list.map((t: any) => ({ ...t, ...(t.into !== undefined ? { into: ref('pokemon', t.into, where) } : {}), ...(t.item !== undefined ? { item: ref('items', t.item, where) } : {}), ...(t.move !== undefined ? { move: ref('moves', t.move, where) } : {}) }))
    : list;

  const customDoc = (kind: CustomKind, data: Record<string, any>, id: string): Record<string, any> => {
    const where = `${kind} ${data.name ?? id}`;
    const out: Record<string, any> = { ...data, id };
    if (Array.isArray(data.triggers)) out.triggers = rules(data.triggers, where);
    if (kind === 'pokemon') {
      if (Array.isArray(data.abilities)) out.abilities = refs('abilities', data.abilities, where);
      if (Array.isArray(data.types)) out.types = refs('types', data.types, where);
      if (data.learnset) out.learnset = Object.fromEntries(Object.entries(data.learnset).map(([k, list]) =>
        [k, Array.isArray(list) ? list.map((m: any) => (m && typeof m === 'object' ? { ...m, name: ref('moves', m.name, where) } : ref('moves', m, where))) : list]));
      if (Array.isArray(data.evolutions)) out.evolutions = data.evolutions.map((e: any) => ({ ...e, target_species: ref('pokemon', e.target_species, where) }));
      if (data.pre_evolution !== undefined) out.pre_evolution = ref('pokemon', data.pre_evolution, where);
      if (data.base_species_id !== undefined) out.base_species_id = ref('pokemon', data.base_species_id, where);
      if (data.transformations !== undefined) out.transformations = transformations(data.transformations, where);
    }
    if (kind === 'moves' && data.type !== undefined) out.type = ref('types', data.type, where);
    if (kind === 'types') {
      for (const f of ['weak_to', 'resistant_to', 'immune_to', 'strong_against', 'weak_against', 'no_effect_against']) if (Array.isArray(data[f])) out[f] = refs('types', data[f], where);
      if (Array.isArray(data.status_immunities)) out.status_immunities = refs('conditions', data.status_immunities, where);
    }
    return out;
  };

  /** The reference fields of a Pokémon (instances, session opponents, battle_state). */
  const pokemonRefs = (p: Record<string, any>, where: string): Record<string, any> => {
    const out: Record<string, any> = { ...p };
    for (const f of ['ability_id', 'original_ability_id']) if (p[f] !== undefined) out[f] = ref('abilities', p[f], where);
    if (Array.isArray(p.available_abilities)) out.available_abilities = p.available_abilities.map((a: any) => (a && typeof a === 'object' ? { ...a, name: ref('abilities', a.name, where) } : a));
    for (const f of ['held_item_id', 'pokeball', 'last_item']) if (p[f]) out[f] = ref('items', p[f], where);
    if (Array.isArray(p.used_items)) out.used_items = refs('items', p.used_items, where);
    if (Array.isArray(p.moveset)) out.moveset = refs('moves', p.moveset, where);
    if (Array.isArray(p.learned_moves)) out.learned_moves = refs('moves', p.learned_moves, where);
    // a battle state can hold the loaded moves keyed by the moveset's spelling
    if (p.moves_details !== undefined) out.moves_details = keyed(p.moves_details, 'moves', where);
    if (Array.isArray(p.types)) out.types = refs('types', p.types, where);
    if (Array.isArray(p.status_conditions)) out.status_conditions = p.status_conditions.map((s: any) => (s && typeof s === 'object' ? { ...s, type: ref('conditions', s.type, where) } : ref('conditions', s, where)));
    if (p.transformations) out.transformations = transformations(p.transformations, where);
    // a homebrew species' instance stored its species doc id (the slugged name); dex numbers are version 3
    if (typeof p.species_id === 'string' && !/^\d+$/.test(p.species_id)) out.species_id = ref('pokemon', p.species_id, where);
    if (p.battle_state && typeof p.battle_state === 'object') out.battle_state = pokemonRefs(p.battle_state, where);
    return out;
  };

  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const writes: WriteOp[] = [];
  const deletes: WriteOp[] = [];
  let renamedDocs = 0;
  let updatedDocs = 0;
  for (const kind of CUSTOM_KINDS) {
    for (const { docId, data } of snap.custom[kind] || []) {
      const id = docIdOf(kind, docId);
      const next = customDoc(kind, data, id);
      if (id === docId && !changed(next, { ...data, id })) continue;
      writes.push({ op: 'set', path: ['campaigns', snap.campaignId, `custom_${kind}`, id], data: next });
      if (id !== docId) { deletes.push({ op: 'delete', path: ['campaigns', snap.campaignId, `custom_${kind}`, docId] }); renamedDocs++; }
      else updatedDocs++;
    }
  }

  const skipped: string[] = [];
  const trainerIds = new Set(snap.trainers.map(t => t.id));
  for (const p of snap.pokemon) {
    const owner = p.owner_id;
    const next = pokemonRefs(p, `Pokémon ${p.nickname || p.name || p.id}`);
    if (!changed(next, p)) continue;
    // firestore.rules ownerInCampaign: the DM may only write a Pokémon that is wild or owned by a campaign trainer
    if (owner && owner !== 'wild' && !trainerIds.has(owner)) { skipped.push(`${p.nickname || p.name || p.id} (owner ${owner} is not in this campaign)`); continue; }
    writes.push({ op: 'set', path: ['pokemon_instances', p.id], data: next });
    updatedDocs++;
  }
  for (const t of snap.trainers) {
    const where = `trainer ${t.name || t.id}`;
    const inventory: Record<string, any> = {};
    for (const [key, item] of Object.entries(t.inventory || {})) {
      const id = ref('items', (item as any)?.id ?? key, where);
      inventory[id] = item && typeof item === 'object' ? { ...(item as any), id } : item;
    }
    const next = { ...t, ...(t.inventory ? { inventory } : {}), ...(Array.isArray(t.active_perks) ? { active_perks: refs('skills', t.active_perks, where) } : {}) };
    if (!changed(next, t)) continue;
    writes.push({ op: 'set', path: ['trainers', t.id], data: next });
    updatedDocs++;
  }
  if (snap.session) {
    const s = snap.session;
    const fe = s.field_effects || {};
    const where = 'battle session';
    const field_effects = { ...fe };
    for (const f of ['weather', 'terrain', 'room']) if (fe[f] !== undefined) field_effects[f] = ref('environments', fe[f], where);
    for (const side of ['player', 'opponent']) {
      if (fe[`${side}Hazards`] !== undefined) field_effects[`${side}Hazards`] = keyed(fe[`${side}Hazards`], 'hazards', where);
      if (fe[`${side}SideConditions`] !== undefined) field_effects[`${side}SideConditions`] = keyed(fe[`${side}SideConditions`], 'side_conditions', where);
    }
    const next: Record<string, any> = { ...s, field_effects };
    if (Array.isArray(s.customOpponents)) next.customOpponents = s.customOpponents.map((p: any) => pokemonRefs(p, `opponent ${p?.name || p?.id}`));
    if (s.queued_actions && typeof s.queued_actions === 'object') next.queued_actions = Object.fromEntries(Object.entries(s.queued_actions).map(([k, a]: [string, any]) =>
      [k, a && typeof a === 'object' ? { ...a, ...(a.moveName ? { moveName: ref('moves', a.moveName, where) } : {}), ...(a.itemId ? { itemId: ref('items', a.itemId, where) } : {}) } : a]));
    if (!s.field_effects) delete next.field_effects;
    if (changed(next, s)) { writes.push({ op: 'set', path: ['sessions', snap.campaignId], data: next }); updatedDocs++; }
  }
  return { writes, deletes, renamedDocs, updatedDocs, skipped };
}

/** Plans every write of version 2 (pure). `ids` comes from assignIds. */
export function planIdsMigration(snap: CampaignSnapshot, ids: Record<string, Record<string, string>>) {
  const unresolved = new Set<string>();
  // alias (registryKey of a legacy name or doc id) -> id, per kind
  const aliases: Partial<Record<CustomKind, Map<string, string>>> = {};
  for (const kind of CUSTOM_KINDS) {
    const map = new Map<string, string>();
    for (const { docId, data } of snap.custom[kind] || []) {
      const id = isHomebrewId(docId) ? docId : ids[kind]?.[docId];
      if (!id) continue;
      map.set(registryKey(docId), id);
      if (typeof data.name === 'string' && !map.has(registryKey(data.name))) map.set(registryKey(data.name), id);
    }
    aliases[kind] = map;
  }

  /** A reference by legacy name -> its id. Ids and official names pass through unchanged (idempotent). */
  const ref: RefFn = (kind, value, where) => {
    if (typeof value !== 'string' || !value.trim() || isHomebrewId(value)) return value;
    const id = aliases[kind]!.get(registryKey(value));
    // an override keeps the official id: the stored spelling ('Rain') already finds it, and the UI matches it as is
    if (id) return registryKey(id) === registryKey(value) ? value : id;
    if (!OPEN_KINDS.has(kind) && !officialIdOf(kind, value) && !KNOWN_WORDS.has(registryKey(value))) unresolved.add(`${kind}: ${value} (${where})`);
    return value;
  };
  const plan = rewriteReferences(snap, ref, (kind, docId) => (isHomebrewId(docId) ? docId : ids[kind]?.[docId] ?? docId));
  return { ...plan, unresolved: [...unresolved].sort() };
}

// Version 5: the kinds whose official ids are PokéAPI slugs. Statuses, weather, terrain, rooms, hazards and side
// conditions keep their engine names as ids (IDS_PLAN "The id rules"); species ids are version 3.
const SLUG_KINDS = new Set<CustomKind>(['moves', 'abilities', 'items', 'types']);
/** PokéAPI's slug rule: 'King's Rock' -> 'kings-rock', 'Poké Ball' -> 'poke-ball', '10,000,000 Volt Thunderbolt' -> '10000000-volt-thunderbolt'. */
const pokeApiSlug = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  .replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');

/**
 * The official id an old spelling of a move, ability, item or type stands for ('Thunderbolt' -> 'thunderbolt',
 * PS's 'thundershock' -> 'thunder-shock'), or undefined when it names no entry the app knows. Items follow PokéAPI's
 * slug rule without a check: the app has no full PokéAPI item list (PS lists only battle items).
 */
export function officialSlugOf(kind: CustomKind, value: string): string | undefined {
  const slug = pokeApiSlug(value);
  if (!slug) return undefined;
  if (kind === 'items') return slug;
  if (kind === 'moves') {
    const ps = getPsMove(value) ?? getPsMove(slug);
    if (ps?.name) return pokeApiSlug(ps.name);
  }
  return officialIdOf(kind, slug) !== undefined ? slug : undefined;
}

/**
 * Plans version 5, part 1 (pure): official references stored in an old spelling ('Thunderbolt', 'Static',
 * 'Leftovers', 'Fire') become their PokéAPI slug. Homebrew ids, slugs and every engine-named kind pass through
 * (idempotent); a spelling that names nothing is left as it was and listed.
 */
export function planSpellingMigration(snap: CampaignSnapshot) {
  const unresolved = new Set<string>();
  const count = { n: 0 };
  const plan = rewriteReferences(snap, spellingRef(snap, unresolved, count));
  return { ...plan, spellingsRewritten: count.n, unresolved: [...unresolved].sort() };
}

/**
 * A typed name -> the id of the campaign's homebrew entry of that name, per kind (version 2 rewrote names only in the
 * params it knew as refs; the version 6 lists were free text then). Only a name, never an id-shaped value: a rule
 * that names official `thunderbolt` keeps it even when a homebrew move is called "thunderbolt".
 */
function homebrewByName(snap: CampaignSnapshot) {
  const byName: Partial<Record<CustomKind, Map<string, string>>> = {};
  for (const kind of CUSTOM_KINDS) {
    byName[kind] = new Map((snap.custom[kind] || []).filter(d => isHomebrewId(d.docId) && typeof d.data.name === 'string').map(d => [registryKey(d.data.name), d.docId]));
  }
  return (kind: CustomKind, value: unknown) => (typeof value === 'string' && value.trim() && !isHomebrewId(value) && pokeApiSlug(value) !== value
    ? byName[kind]?.get(registryKey(value)) : undefined);
}

/** Version 5's rewrite of one reference (shared with version 6): an old official spelling -> its slug. */
function spellingRef(snap: CampaignSnapshot, unresolved: Set<string>, count: { n: number }): RefFn {
  const customIds = new Set(CUSTOM_KINDS.flatMap(kind => (snap.custom[kind] || []).map(d => `${kind}:${d.docId}`)));
  const named = homebrewByName(snap);
  return (kind, value, where) => {
    // a typed name in a list param that was free text before version 6 ('Spark Link'): its homebrew entry's id
    const hb = named(kind, value);
    if (hb) return hb;
    // a species id whose default variety PokéAPI renamed ('pyroar' -> 'pyroar-male') becomes the new id
    if (kind === 'pokemon' && typeof value === 'string' && value && !isHomebrewId(value) && !/^\d+$/.test(value) && !isOfficialSpecies(value) && !customIds.has(`pokemon:${value}`)) {
      const id = officialSpeciesId(value);
      if (id && id !== value) { count.n++; return id; }
      return value;
    }
    if (!SLUG_KINDS.has(kind) || typeof value !== 'string' || !value || isHomebrewId(value) || customIds.has(`${kind}:${value}`)) return value;
    // a slug passes; so does every PokéAPI slug that is also a PS id, but PS's 'thundershock' becomes 'thunder-shock'
    if (pokeApiSlug(value) === value && (kind !== 'moves' || value.includes('-') || !getPsMove(value))) return value;
    const id = officialSlugOf(kind, value);
    if (id === value) return value;
    if (id === undefined) { unresolved.add(`${kind}: ${value} (${where})`); return value; }
    count.n++;
    return id;
  };
}

/**
 * Plans version 6 (pure): the last free-text comma-list rule params are multi-ref params (call_forward.move,
 * combo_move.partners, ignore_weather.weathers, ignore_type_immunity.move_types, eject_on_drop.except_moves,
 * disable_status_moves.except, remove_hazards.hazards, remove_side_conditions.conditions, extend_field_duration.name,
 * set_type / change_form types, set_side_condition.requires_weather, bypass_status_immunity.bypass_type). The shared
 * walk splits a stored string into a list; each name ('Spark Link') becomes its homebrew entry's id, else the
 * official id (version 5's slug rule for moves and types; fields, hazards and side conditions keep engine names;
 * 'all' stays). A name that matches nothing is kept and listed. Ids pass through, so a re-run changes nothing.
 */
export function planListParamsMigration(snap: CampaignSnapshot) {
  const unresolved = new Set<string>();
  const count = { n: 0 };
  const slugs = spellingRef(snap, unresolved, count);
  const named = homebrewByName(snap);
  const ref: RefFn = (kind, value, where) => {
    if (typeof value !== 'string' || !value.trim() || isHomebrewId(value)) return value;
    const hb = named(kind, value);
    if (hb) return hb;
    if (SLUG_KINDS.has(kind) || kind === 'pokemon') return slugs(kind, value, where);
    if (!officialIdOf(kind, value) && !KNOWN_WORDS.has(registryKey(value)) && !(snap.custom[kind] || []).some(d => registryKey(d.docId) === registryKey(value))) unresolved.add(`${kind}: ${value} (${where})`);
    return value;
  };
  const plan = rewriteReferences(snap, ref);
  return { ...plan, spellingsRewritten: count.n, unresolved: [...unresolved].sort() };
}

const sameList = (a: unknown, b: unknown) => JSON.stringify((Array.isArray(a) ? a : []).map(t => String(t).toLowerCase())) === JSON.stringify(b);

/**
 * The species id a stored species reference stands for (version 3). A PokéAPI number becomes its species id, and a
 * base species number becomes the form `hint` (the stored Pokémon) shows: its name ('raichu-alola'), else its types
 * when exactly one form has them. An official name becomes its id ('Charmeleon' -> 'charmeleon'). Ids pass through.
 */
export function speciesIdFor(value: any, hint?: Record<string, any>): { id: any; unresolved?: boolean } {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string' || !raw.trim() || isHomebrewId(raw)) return { id: value };
  if (!/^\d+$/.test(raw.trim())) return { id: officialSpeciesId(raw) ?? value };
  const base = speciesIdOfNumber(raw.trim());
  if (!base) return { id: value, unresolved: true };
  const forms = officialFormsOf(base);
  if (!forms.length || !hint) return { id: base };
  const named = officialSpeciesId(hint.name);
  if (named && forms.includes(named)) return { id: named };
  if (Array.isArray(hint.types) && hint.types.length && !sameList(hint.types, officialTypesOf(base))) {
    const match = forms.filter(f => sameList(hint.types, officialTypesOf(f)));
    if (match.length === 1) return { id: match[0] };
  }
  return { id: base };
}

/** Plans every write of version 3, dex numbers -> species ids (pure). */
export function planSpeciesMigration(snap: CampaignSnapshot) {
  const unresolved = new Set<string>();
  const species = (value: any, hint: Record<string, any> | undefined, where: string) => {
    const r = speciesIdFor(value, hint);
    if (r.unresolved) unresolved.add(`species: ${value} (${where})`);
    return r.id;
  };
  const transformations = (list: any, where: string) => Array.isArray(list)
    ? list.map((t: any) => (t && t.into !== undefined ? { ...t, into: species(t.into, undefined, where) } : t)) : list;
  const rules = (list: any, where: string) => mapRuleRefs(list, (kind, value) => (kind === 'pokemon' ? species(value, undefined, where) : value));

  /** A stored Pokémon: its species (from its own name / types), the base form it keeps in battle, its battle state. */
  const pokemon = (p: Record<string, any>, where: string, hint: Record<string, any> = p, top = true): Record<string, any> => {
    const out: Record<string, any> = { ...p };
    if (p.species_id !== undefined) out.species_id = species(p.species_id, hint, where);
    if (top && dexNumberOf(out.species_id) !== undefined) out.dex_number = dexNumberOf(out.species_id);
    if (p.form_base && typeof p.form_base === 'object') out.form_base = pokemon(p.form_base, where, p.form_base, false);
    // battle_state holds in-battle changes (a Soak'd type); the stored Pokémon says which form it is
    if (p.battle_state && typeof p.battle_state === 'object') out.battle_state = pokemon(p.battle_state, where, p, false);
    if (p.transformations !== undefined) out.transformations = transformations(p.transformations, where);
    return out;
  };

  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const writes: WriteOp[] = [];
  const skipped: string[] = [];
  let updatedDocs = 0;
  let speciesRewritten = 0;
  for (const kind of CUSTOM_KINDS) {
    for (const { docId, data } of snap.custom[kind] || []) {
      const where = `${kind} ${data.name ?? docId}`;
      const out: Record<string, any> = { ...data };
      if (Array.isArray(data.triggers)) out.triggers = rules(data.triggers, where);
      if (kind === 'pokemon') {
        if (Array.isArray(data.evolutions)) out.evolutions = data.evolutions.map((e: any) => (e && typeof e === 'object' ? { ...e, target_species: species(e.target_species, undefined, where) } : e));
        if (data.pre_evolution !== undefined) out.pre_evolution = species(data.pre_evolution, undefined, where);
        if (data.base_species_id !== undefined) out.base_species_id = species(data.base_species_id, undefined, where);
        if (data.transformations !== undefined) out.transformations = transformations(data.transformations, where);
      }
      if (changed(out, data)) { writes.push({ op: 'set', path: ['campaigns', snap.campaignId, `custom_${kind}`, docId], data: out }); updatedDocs++; }
    }
  }
  const trainerIds = new Set(snap.trainers.map(t => t.id));
  for (const p of snap.pokemon) {
    const name = p.nickname || p.name || p.id;
    const next = pokemon(p, `Pokémon ${name}`);
    if (!changed(next, p)) continue;
    if (p.owner_id && p.owner_id !== 'wild' && !trainerIds.has(p.owner_id)) { skipped.push(`${name} (owner ${p.owner_id} is not in this campaign)`); continue; }
    writes.push({ op: 'set', path: ['pokemon_instances', p.id], data: next });
    updatedDocs++;
    if (next.species_id !== p.species_id) speciesRewritten++;
  }
  if (snap.session && Array.isArray(snap.session.customOpponents)) {
    const customOpponents = snap.session.customOpponents.map((p: any) => (p && typeof p === 'object' ? pokemon(p, `opponent ${p.name || p.id}`) : p));
    if (changed(customOpponents, snap.session.customOpponents)) {
      speciesRewritten += customOpponents.filter((p: any, i: number) => p?.species_id !== snap.session!.customOpponents[i]?.species_id).length;
      writes.push({ op: 'set', path: ['sessions', snap.campaignId], data: { ...snap.session, customOpponents } });
      updatedDocs++;
    }
  }
  return { writes, updatedDocs, speciesRewritten, unresolved: [...unresolved].sort(), skipped };
}

/** The campaign doc's policy maps and the kinds their keys name (blacklist: any picked kind). */
const POLICY_MAPS: Record<string, CustomKind[]> = {
  blacklist: ['pokemon', 'items', 'moves', 'abilities'], spawnRarities: ['pokemon'], biomeOverrides: ['pokemon'],
  itemEconomics: ['items'], moveRestraints: ['moves'],
};

/**
 * Plans version 4 (pure): the policy maps were keyed by the slugged name ('kantonian-pikachu'); a homebrew entry's key
 * becomes its id. Official keys are already their slug id; ids pass through (idempotent).
 */
export function planPolicyMigration(snap: CampaignSnapshot) {
  const byName = new Map<string, string>();
  const update: Record<string, any> = {};
  for (const [field, kinds] of Object.entries(POLICY_MAPS)) {
    const map = snap.campaign[field];
    if (!map || typeof map !== 'object') continue;
    const next: Record<string, any> = {};
    byName.clear();
    for (const kind of kinds) for (const { docId, data } of snap.custom[kind] || []) {
      for (const alias of [data.name, docId]) if (typeof alias === 'string') byName.set(registryKey(alias), docId);
    }
    for (const [key, value] of Object.entries(map)) {
      const id = isHomebrewId(key) ? key : byName.get(registryKey(key)) ?? key;
      if (!(id in next) || id === key) next[id] = value; // a key already on the id wins over its legacy spelling
    }
    if (JSON.stringify(next) !== JSON.stringify(map)) update[field] = next;
  }
  return { update, updatedDocs: Object.keys(update).length ? 1 : 0, unresolved: [] as string[], skipped: [] as string[] };
}

const BAN_KINDS = ['pokemon', 'items', 'moves', 'abilities'] as const;
const isBanRule = (v: unknown) => !!v && typeof v === 'object' && ('teamBlocked' in v || 'wildBlocked' in v);

/**
 * Plans version 5, part 2 (pure): the blacklist was one map keyed by id for every kind, so an official move and item
 * sharing an id ('metronome') shared one ban. It becomes one map per kind (`blacklist.moves.metronome`). A homebrew
 * id goes to the kind of its doc; an official id to every kind that has it (listed when that is more than one: the
 * ban covered all of them before); an id no list in the app knows is an item (the one kind whose full list is
 * PokéAPI's). A ban on a homebrew entry that no longer exists did nothing and is dropped (listed). Already nested
 * maps pass through (idempotent).
 */
export function planBanKindsMigration(snap: CampaignSnapshot) {
  const map = snap.campaign.blacklist;
  const notes: string[] = [];
  const unresolved: string[] = [];
  if (!map || typeof map !== 'object' || !Object.values(map).some(isBanRule)) return { update: {}, updatedDocs: 0, unresolved, skipped: [] as string[], notes };
  const next: Record<string, Record<string, any>> = {};
  for (const [key, value] of Object.entries(map)) if (!isBanRule(value) && (BAN_KINDS as readonly string[]).includes(key) && value && typeof value === 'object') next[key] = { ...(value as object) };
  const homebrewKind = (id: string) => BAN_KINDS.find(kind => (snap.custom[kind] || []).some(d => d.docId === id));
  for (const [key, rule] of Object.entries(map)) {
    if (!isBanRule(rule)) continue;
    const id = isHomebrewId(key) || pokeApiSlug(key) === key ? key : pokeApiSlug(key);
    let kinds: string[];
    if (isHomebrewId(id)) {
      const kind = homebrewKind(id);
      if (!kind) { unresolved.push(`ban: ${key} (no such homebrew entry; the ban did nothing and was dropped)`); continue; }
      kinds = [kind];
    } else {
      kinds = [
        ...(dexNumberOf(id) !== undefined || homebrewKind(id) === 'pokemon' ? ['pokemon'] : []),
        ...(officialIdOf('moves', id) !== undefined || homebrewKind(id) === 'moves' ? ['moves'] : []),
        ...(officialIdOf('abilities', id) !== undefined || homebrewKind(id) === 'abilities' ? ['abilities'] : []),
        ...(officialIdOf('items', id) !== undefined || getPsItem(id) || homebrewKind(id) === 'items' ? ['items'] : []),
      ];
      if (!kinds.length) kinds = ['items'];
      if (kinds.length > 1) notes.push(`${displayLabel(id)}: one ban became a ban on the ${kinds.map(k => k.replace(/s$/, '')).join(' and the ')} (lift the one you don't want)`);
    }
    for (const kind of kinds) (next[kind] ??= {})[id] ??= rule;
  }
  return { update: { blacklist: next }, updatedDocs: 1, unresolved, skipped: [] as string[], notes };
}
const displayLabel = (id: string) => id.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** The DM's result dialog text (IDS_PLAN migration step 8). */
export function migrationSummaryText(s: MigrationSummary): string {
  const lines: string[] = [];
  if (s.renamedDocs) lines.push(`Gave ${s.renamedDocs} homebrew ${s.renamedDocs === 1 ? 'entry' : 'entries'} a permanent ID. Renaming homebrew no longer breaks anything that uses it.`);
  if (s.updatedDocs) lines.push(`Updated ${s.updatedDocs} Pokémon, trainer, homebrew and battle ${s.updatedDocs === 1 ? 'record' : 'records'}.`);
  if (s.spellingsRewritten) lines.push(`${s.spellingsRewritten} official ${s.spellingsRewritten === 1 ? 'move, ability, item or type is' : 'moves, abilities, items and types are'} now stored by ID ('Thunderbolt' -> thunderbolt).`);
  if (s.speciesRewritten) lines.push(`${s.speciesRewritten} Pokémon now name their species (and form) by its ID instead of a Pokédex number.`);
  if (s.unresolved.length) lines.push(`\nThese references match nothing in the campaign and were left as they were (they do nothing in battle and show as missing):\n${s.unresolved.map(u => `• ${u}`).join('\n')}`);
  if (s.notes?.length) lines.push(`\nWorth a look:\n${s.notes.map(u => `• ${u}`).join('\n')}`);
  if (s.skipped.length) lines.push(`\nNot updated (they belong to a trainer outside this campaign):\n${s.skipped.map(u => `• ${u}`).join('\n')}`);
  return lines.length ? lines.join('\n') : 'Nothing to update: this campaign\'s data was already in the current shape.';
}

const BATCH = 400; // Firestore allows 500 writes per batch
const chunks = <T>(list: T[]) => Array.from({ length: Math.ceil(list.length / BATCH) }, (_, i) => list.slice(i * BATCH, (i + 1) * BATCH));

/** Runs every pending migration step for one campaign (the DM's browser). Idempotent; resumes after a crash. */
export async function migrateCampaignData(io: MigrationIO): Promise<MigrationSummary> {
  let snap = await io.read();
  const version = () => Number(snap.campaign.data_version ?? 1);
  const summary: MigrationSummary = { alreadyCurrent: version() >= DATA_VERSION, renamedDocs: 0, updatedDocs: 0, unresolved: [], skipped: [], speciesRewritten: 0, spellingsRewritten: 0, notes: [] };
  if (summary.alreadyCurrent) return summary;
  const campaignPath = ['campaigns', snap.campaignId];
  const add = (plan: { updatedDocs: number; unresolved: string[]; skipped: string[] }) => {
    summary.updatedDocs += plan.updatedDocs;
    summary.unresolved = [...new Set([...summary.unresolved, ...plan.unresolved])].sort();
    summary.skipped = [...new Set([...summary.skipped, ...plan.skipped])];
  };
  if (version() < 2) {
    const { ids, fresh } = assignIds(snap, io.newId);
    // 1. the id map first, so a re-run after a crash gives every doc the same id
    if (fresh) await io.commit([{ op: 'update', path: campaignPath, data: { migration_ids: ids } }]);
    const plan = planIdsMigration(snap, ids);
    // 2. new docs and rewritten references, 3. then the legacy docs, 4. then the version (only when all of it landed)
    for (const ops of chunks(plan.writes)) await io.commit(ops);
    for (const ops of chunks(plan.deletes)) await io.commit(ops);
    await io.commit([{ op: 'update', path: campaignPath, data: { data_version: 2, migration_ids: null } }]);
    summary.renamedDocs = plan.renamedDocs;
    add(plan);
    snap = await io.read();
  }
  if (version() < 3) {
    const plan = planSpeciesMigration(snap);
    for (const ops of chunks(plan.writes)) await io.commit(ops);
    await io.commit([{ op: 'update', path: campaignPath, data: { data_version: 3 } }]);
    summary.speciesRewritten = plan.speciesRewritten;
    add(plan);
    snap = await io.read();
  }
  if (version() < 4) {
    const plan = planPolicyMigration(snap);
    // the maps and the version in one write: Firestore replaces each map field whole
    await io.commit([{ op: 'update', path: campaignPath, data: { ...plan.update, data_version: 4 } }]);
    add(plan);
    snap = await io.read();
  }
  if (version() < 5) {
    const plan = planSpellingMigration(snap);
    for (const ops of chunks(plan.writes)) await io.commit(ops);
    // the bans per kind and the version in one write (Firestore replaces the blacklist field whole)
    const bans = planBanKindsMigration(snap);
    await io.commit([{ op: 'update', path: campaignPath, data: { ...bans.update, data_version: 5 } }]);
    summary.spellingsRewritten = plan.spellingsRewritten;
    summary.notes = bans.notes;
    add(plan);
    add(bans);
    snap = await io.read();
  }
  if (version() < 6) {
    const plan = planListParamsMigration(snap);
    for (const ops of chunks(plan.writes)) await io.commit(ops);
    await io.commit([{ op: 'update', path: campaignPath, data: { data_version: 6 } }]);
    summary.spellingsRewritten += plan.spellingsRewritten;
    add(plan);
  }
  return summary;
}
