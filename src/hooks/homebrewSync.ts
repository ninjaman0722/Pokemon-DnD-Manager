// The non-React core of useHomebrewSync: mirrors a campaign's custom_* collections into the engine registries.
// `subscribe` is Firestore's onSnapshot in the app (useHomebrewSync) and an in-memory feed in the end-to-end tests
// (engine/__tests__/helpers/homebrewE2E.ts), so both run this same code.
import { AbilityMechanics } from '../engine/data/abilities';
import { ItemMechanics } from '../engine/data/items';
import { StatusMechanics, CustomStatusDurations, CustomStatusKinds, CustomStatusDisplay, type StatusDisplay } from '../engine/data/statuses';
import { WeatherMechanics, TerrainMechanics, HazardMechanics, RoomMechanics, SideConditionMechanics } from '../engine/data/fields';
import { TypeEffectiveness } from '../engine/TypeDictionary';
import { TrainerSkillMechanics } from '../engine/data/skills';
import { officialEntry, registryKey } from '../engine/data/registry';
import { rememberLabels, forgetLabel } from '../utils/slug';
import { CustomItemData, type PsItem } from '../engine/psMoves';

export type EnvType = 'weather' | 'terrain' | 'room';

/** The part of a Firestore DocumentChange the sync reads. */
export interface HomebrewDocChange {
  type: 'added' | 'modified' | 'removed';
  doc: { id: string; data: () => any };
}
/** Listens to campaigns/{campaign}/{subcollection}; returns the unsubscribe. */
export type HomebrewSubscribe = (subcollection: string, onChanges: (changes: HomebrewDocChange[]) => void) => () => void;
export type EnvNames = Record<EnvType, string[]>;

type Registry = Record<string, any>;

// Overrides are partial (Kendon, TARGET.md Decisions 1): a field the doc doesn't set keeps the official value.
// A doc with no `triggers` keeps the official rules (a new entry gets none).
const toTriggers = (data: any, official: unknown) => data.triggers ?? (official === undefined ? [] : undefined);
const TYPE_LISTS = ['weak_to', 'resistant_to', 'immune_to', 'strong_against', 'weak_against', 'no_effect_against', 'status_immunities'];
const toTypeRelation = (data: any, official: any) => {
  const own: Record<string, any> = {};
  for (const f of TYPE_LISTS) if (Array.isArray(data[f])) own[f] = data[f].map((x: string) => String(x).toLowerCase());
  if (data.color_hex !== undefined) own.color_hex = data.color_hex;
  return { weak_to: [], resistant_to: [], immune_to: [], ...official, ...own };
};

/** Item editor's "Static math modifiers" panel: a held-item stat multiplier, as the passive rule Choice Band uses. */
const STAT_NAMES: Record<string, string> = { attack: 'Attack', defense: 'Defense', 'special-attack': 'Sp. Atk', 'special-defense': 'Sp. Def', speed: 'Speed' };
const toItemRules = (data: any, official: any) => {
  const rules = toTriggers(data, official);
  const stat = STAT_NAMES[String(data.modifiers?.stat_target || '')];
  const multiplier = Number(data.modifiers?.multiplier);
  if (!stat || !Number.isFinite(multiplier) || multiplier <= 0 || multiplier === 1) return rules;
  return [...(rules ?? official ?? []), { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multiply_stat', parameters: { stat, multiplier } }] }];
};

/** The Item editor's Battle data in PS's item shape (getPsItem): Fling power and effect, berry, can't be removed. */
const FLING_STATUSES = ['brn', 'par', 'psn', 'tox'];
const toItemData = (data: any): PsItem | undefined => {
  const out: PsItem = {};
  const power = Number(data.fling_power);
  if (Number.isFinite(power) && power > 0) {
    out.fling = { basePower: Math.trunc(power) };
    if (FLING_STATUSES.includes(data.fling_effect)) out.fling.status = data.fling_effect;
    else if (data.fling_effect === 'flinch') out.fling.volatileStatus = 'flinch';
  }
  if (data.is_berry === true) out.isBerry = true;
  if (data.cannot_be_removed === true) out.takeLocked = 'always';
  return Object.keys(out).length ? out : undefined;
};

/** Status editor's table fields, checked (stored data is untrusted: the colour must be a hex colour). */
const toStatusDisplay = (data: any): StatusDisplay | undefined => {
  const out: StatusDisplay = {};
  const abbr = typeof data.abbreviation === 'string' ? data.abbreviation.trim().slice(0, 3).toUpperCase() : '';
  if (abbr) out.abbreviation = abbr;
  if (typeof data.color_hex === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(data.color_hex)) out.color_hex = data.color_hex;
  if (typeof data.cure_condition === 'string' && data.cure_condition.trim()) out.cure_condition = data.cure_condition.trim();
  const dc = Number(data.catch_dc_modifier);
  if (Number.isFinite(dc) && dc !== 0) out.catch_dc_modifier = Math.trunc(dc);
  return Object.keys(out).length ? out : undefined;
};

/** Starts every campaign listener; the returned function stops them and removes what they added. */
export function startHomebrewSync(subscribe: HomebrewSubscribe, onEnvNames: (names: EnvNames) => void = () => {}): () => void {
  // Each cleanup unsubscribes and deletes the keys that listener added to the registries.
  const cleanups: (() => void)[] = [];

  // Mirror one subcollection into a registry, keyed by the doc id (DOCS/homebrew/IDS_PLAN.md): 'hb-…' for homebrew,
  // the official id for an override, so a rename changes nothing. Every registry read goes through the same key
  // (engine/data/registry.ts). Registries keep official entries untouched: an override (Intimidate, Rain) is laid
  // over the official entry while the campaign is open, and deleting it or leaving the page uncovers it again.
  // `pick` chooses the registry per doc (environments route by data.type); `onDocs` sees the current docs.
  const syncRegistry = (
    subcollection: string,
    pick: (data: any) => Registry | undefined,
    toValue: (data: any, official: any) => any = toTriggers,
    onDocs?: (docs: Map<string, any>) => void
  ) => {
    const docKeys = new Map<string, { registry: Registry, key: string }>(); // docId -> where it was written
    const docs = new Map<string, any>();
    const unsub = subscribe(subcollection, (changes) => {
      changes.forEach((change) => {
        const old = docKeys.get(change.doc.id);
        if (old) delete old.registry[old.key];
        docKeys.delete(change.doc.id);
        docs.delete(change.doc.id);
        if (change.type === 'removed') { forgetLabel(change.doc.id); return; }
        const data = change.doc.data();
        docs.set(change.doc.id, data);
        rememberLabels([{ id: change.doc.id, name: data.name }]);
        const registry = pick(data);
        if (!registry) return;
        const key = registryKey(change.doc.id);
        const value = toValue(data, officialEntry(registry, key));
        if (value === undefined) return;
        registry[key] = value;
        docKeys.set(change.doc.id, { registry, key });
      });
      onDocs?.(docs);
    });
    cleanups.push(() => {
      unsub();
      docKeys.forEach(({ registry, key }) => { delete registry[key]; });
    });
  };
  const into = (registry: Registry) => () => registry;

  syncRegistry('custom_abilities', into(AbilityMechanics));
  syncRegistry('custom_items', into(ItemMechanics), toItemRules);
  // Its Fling power / effect, berry flag and "can't be removed" (GAPS B5)
  syncRegistry('custom_items', into(CustomItemData), toItemData);
  syncRegistry('custom_conditions', into(StatusMechanics));
  // A condition's length (StatusEditor durations panel), read through ruleHelpers statusDuration
  syncRegistry('custom_conditions', into(CustomStatusDurations), (data: any) => data.duration || undefined);
  // Its Volatile box: volatiles clear on switch-out and don't count as the one major status (GAPS A4)
  syncRegistry('custom_conditions', into(CustomStatusKinds), (data: any) => typeof data.is_volatile === 'boolean' ? { is_volatile: data.is_volatile } : undefined);
  // Its pill abbreviation / colour, cure text and catch DC modifier (GAPS C1)
  syncRegistry('custom_conditions', into(CustomStatusDisplay), toStatusDisplay);
  syncRegistry('custom_side_conditions', into(SideConditionMechanics));
  syncRegistry('custom_hazards', into(HazardMechanics));
  // custom_moves are NOT mirrored into MoveMechanics: a homebrew move carries its own triggers in moves_details
  // (customMoveData), and moveOwnRules reads only those, so its rules count once (GAPS A2).
  syncRegistry('custom_types', into(TypeEffectiveness), toTypeRelation);
  syncRegistry('custom_skills', into(TrainerSkillMechanics));

  // Environments: data.type routes each doc to the weather, terrain or room registry, and the ids feed the
  // custom weather/terrain/room lists (labels: displayName).
  const envRegistries: Record<EnvType, Registry> = { weather: WeatherMechanics, terrain: TerrainMechanics, room: RoomMechanics };
  syncRegistry('custom_environments', (data) => envRegistries[data.type as EnvType], toTriggers, (docs) => {
    const names = (type: EnvType) => [...docs].filter(([, d]) => d.type === type).map(([id]) => id);
    onEnvNames({ weather: names('weather'), terrain: names('terrain'), room: names('room') });
  });

  return () => cleanups.forEach((cleanup) => cleanup());
}
