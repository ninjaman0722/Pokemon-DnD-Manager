// The one-time names -> ids migration of a campaign (DOCS/homebrew/IDS_PLAN.md, "The migration").
//
// Campaign data before `data_version: 2` keyed homebrew docs by their slugged name and referenced every entry by
// name. This module gives each homebrew doc a stable id ('hb-<auto id>', or the official id when the doc overrides an
// official entry), then rewrites every reference in the campaign to that id. It is the ONLY code that resolves the
// legacy name shapes; nothing else reads them.
//
// Safe to re-run after a crash: the legacy-doc -> id map is saved on the campaign doc before any other write and is
// reused by a re-run, every rewrite maps an id to itself, and the version is bumped only at the very end.
import { registryKey, officialEntry } from '../../engine/data/registry';
import { AbilityMechanics } from '../../engine/data/abilities';
import { ItemMechanics } from '../../engine/data/items';
import { StatusMechanics } from '../../engine/data/statuses';
import { WeatherMechanics, TerrainMechanics, RoomMechanics, HazardMechanics, SideConditionMechanics } from '../../engine/data/fields';
import { TypeEffectiveness } from '../../engine/TypeDictionary';
import { TrainerSkillMechanics } from '../../engine/data/skills';
import { MoveMechanics } from '../../engine/data/MoveMechanics';
import { getPsMove } from '../../engine/psMoves';
import { statusId } from '../../engine/rules/ruleHelpers';
import { EVENTS, CONDITIONS, ACTIONS, type RefKind } from '../../engine/rules/RuleDictionary';
import { isHomebrewId } from '../../utils/slug';
import type { CustomKind } from '../db';

/** Campaign data shape version: 1 (or missing) = names, 2 = ids. */
export const DATA_VERSION = 2;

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
}

const REF_TO_CUSTOM: Record<RefKind, CustomKind> = {
  status: 'conditions', weather: 'environments', terrain: 'environments', room: 'environments', side_condition: 'side_conditions',
  hazard: 'hazards', item: 'items', ability: 'abilities', type: 'types', species: 'pokemon', move: 'moves', skill: 'skills',
};

// rule / condition / action id -> parameter id -> the custom kind it names
const REF_PARAMS = new Map<string, Map<string, CustomKind>>();
for (const def of [...EVENTS, ...CONDITIONS, ...ACTIONS] as { id: string; parameters?: { id: string; type: string; ref_kind?: RefKind }[] }[]) {
  for (const p of def.parameters || []) {
    if (p.type !== 'ref' || !p.ref_kind) continue;
    const params = REF_PARAMS.get(def.id) ?? REF_PARAMS.set(def.id, new Map()).get(def.id)!;
    params.set(p.id, REF_TO_CUSTOM[p.ref_kind]);
  }
}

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

/** Plans every write (pure). `ids` comes from assignIds. */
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
  const ref = (kind: CustomKind, value: any, where: string): any => {
    if (typeof value !== 'string' || !value.trim() || isHomebrewId(value)) return value;
    const id = aliases[kind]!.get(registryKey(value));
    // an override keeps the official id: the stored spelling ('Rain') already finds it, and the UI matches it as is
    if (id) return registryKey(id) === registryKey(value) ? value : id;
    if (!OPEN_KINDS.has(kind) && !officialIdOf(kind, value) && !KNOWN_WORDS.has(registryKey(value))) unresolved.add(`${kind}: ${value} (${where})`);
    return value;
  };
  const refs = (kind: CustomKind, list: any, where: string) => (Array.isArray(list) ? list.map(v => ref(kind, v, where)) : list);

  const rules = (list: any, where: string) => Array.isArray(list) ? list.map((rule: any) => {
    const part = (p: any) => {
      const kinds = p && REF_PARAMS.get(p.id);
      if (!kinds || !p.parameters) return p;
      const parameters = { ...p.parameters };
      for (const [param, kind] of kinds) if (param in parameters) parameters[param] = ref(kind, parameters[param], where);
      return { ...p, parameters };
    };
    return { ...rule, event: part(rule?.event), conditions: (rule?.conditions || []).map(part), actions: (rule?.actions || []).map(part) };
  }) : list;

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
    if (p.ability_id !== undefined) out.ability_id = ref('abilities', p.ability_id, where);
    if (Array.isArray(p.available_abilities)) out.available_abilities = p.available_abilities.map((a: any) => (a && typeof a === 'object' ? { ...a, name: ref('abilities', a.name, where) } : a));
    if (p.held_item_id) out.held_item_id = ref('items', p.held_item_id, where);
    if (p.pokeball) out.pokeball = ref('items', p.pokeball, where);
    if (Array.isArray(p.moveset)) out.moveset = refs('moves', p.moveset, where);
    if (Array.isArray(p.learned_moves)) out.learned_moves = refs('moves', p.learned_moves, where);
    if (Array.isArray(p.types)) out.types = refs('types', p.types, where);
    if (Array.isArray(p.status_conditions)) out.status_conditions = p.status_conditions.map((s: any) => (s && typeof s === 'object' ? { ...s, type: ref('conditions', s.type, where) } : ref('conditions', s, where)));
    if (p.transformations) out.transformations = transformations(p.transformations, where);
    // a homebrew species' instance stored its species doc id (the slugged name); dex numbers are phase 5
    if (typeof p.species_id === 'string' && !/^\d+$/.test(p.species_id) && aliases.pokemon!.has(registryKey(p.species_id))) out.species_id = ref('pokemon', p.species_id, where);
    if (p.battle_state && typeof p.battle_state === 'object') out.battle_state = pokemonRefs(p.battle_state, where);
    return out;
  };

  const writes: WriteOp[] = [];
  const deletes: WriteOp[] = [];
  let renamedDocs = 0;
  for (const kind of CUSTOM_KINDS) {
    for (const { docId, data } of snap.custom[kind] || []) {
      const id = isHomebrewId(docId) ? docId : ids[kind]?.[docId] ?? docId;
      writes.push({ op: 'set', path: ['campaigns', snap.campaignId, `custom_${kind}`, id], data: customDoc(kind, data, id) });
      if (id !== docId) { deletes.push({ op: 'delete', path: ['campaigns', snap.campaignId, `custom_${kind}`, docId] }); renamedDocs++; }
    }
  }

  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  let updatedDocs = 0;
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
    const keyed = (obj: any, kind: CustomKind) => (obj && typeof obj === 'object' ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [ref(kind, k, where), v])) : obj);
    const field_effects = { ...fe };
    for (const f of ['weather', 'terrain', 'room']) if (fe[f] !== undefined) field_effects[f] = ref('environments', fe[f], where);
    for (const side of ['player', 'opponent']) {
      if (fe[`${side}Hazards`] !== undefined) field_effects[`${side}Hazards`] = keyed(fe[`${side}Hazards`], 'hazards');
      if (fe[`${side}SideConditions`] !== undefined) field_effects[`${side}SideConditions`] = keyed(fe[`${side}SideConditions`], 'side_conditions');
    }
    const next: Record<string, any> = { ...s, field_effects };
    if (Array.isArray(s.customOpponents)) next.customOpponents = s.customOpponents.map((p: any) => pokemonRefs(p, `opponent ${p?.name || p?.id}`));
    if (s.queued_actions && typeof s.queued_actions === 'object') next.queued_actions = Object.fromEntries(Object.entries(s.queued_actions).map(([k, a]: [string, any]) =>
      [k, a && typeof a === 'object' ? { ...a, ...(a.moveName ? { moveName: ref('moves', a.moveName, where) } : {}), ...(a.itemId ? { itemId: ref('items', a.itemId, where) } : {}) } : a]));
    if (!s.field_effects) delete next.field_effects;
    if (changed(next, s)) { writes.push({ op: 'set', path: ['sessions', snap.campaignId], data: next }); updatedDocs++; }
  }

  return { writes, deletes, renamedDocs, updatedDocs, unresolved: [...unresolved].sort(), skipped };
}

/** The DM's result dialog text (IDS_PLAN migration step 8). */
export function migrationSummaryText(s: MigrationSummary): string {
  const lines = [`Gave ${s.renamedDocs} homebrew ${s.renamedDocs === 1 ? 'entry' : 'entries'} a permanent ID and updated ${s.updatedDocs} Pokémon, trainer and battle records. Renaming homebrew no longer breaks anything that uses it.`];
  if (s.unresolved.length) lines.push(`\nThese references match nothing in the campaign and were left as they were (they do nothing in battle and show as missing):\n${s.unresolved.map(u => `• ${u}`).join('\n')}`);
  if (s.skipped.length) lines.push(`\nNot updated (they belong to a trainer outside this campaign):\n${s.skipped.map(u => `• ${u}`).join('\n')}`);
  return lines.join('\n');
}

const BATCH = 400; // Firestore allows 500 writes per batch
const chunks = <T>(list: T[]) => Array.from({ length: Math.ceil(list.length / BATCH) }, (_, i) => list.slice(i * BATCH, (i + 1) * BATCH));

/** Runs the migration for one campaign (the DM's browser). Idempotent; resumes after a crash. */
export async function migrateCampaignIds(io: MigrationIO): Promise<MigrationSummary> {
  const snap = await io.read();
  if (Number(snap.campaign.data_version ?? 1) >= DATA_VERSION) return { alreadyCurrent: true, renamedDocs: 0, updatedDocs: 0, unresolved: [], skipped: [] };
  const campaignPath = ['campaigns', snap.campaignId];
  const { ids, fresh } = assignIds(snap, io.newId);
  // 1. the id map first, so a re-run after a crash gives every doc the same id
  if (fresh) await io.commit([{ op: 'update', path: campaignPath, data: { migration_ids: ids } }]);
  const plan = planIdsMigration(snap, ids);
  // 2. new docs and rewritten references, 3. then the legacy docs, 4. then the version (only when all of it landed)
  for (const ops of chunks(plan.writes)) await io.commit(ops);
  for (const ops of chunks(plan.deletes)) await io.commit(ops);
  await io.commit([{ op: 'update', path: campaignPath, data: { data_version: DATA_VERSION, migration_ids: null } }]);
  return { alreadyCurrent: false, renamedDocs: plan.renamedDocs, updatedDocs: plan.updatedDocs, unresolved: plan.unresolved, skipped: plan.skipped };
}
