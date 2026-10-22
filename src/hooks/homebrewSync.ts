// The non-React core of useHomebrewSync: mirrors a campaign's custom_* collections into the engine registries.
// `subscribe` is Firestore's onSnapshot in the app (useHomebrewSync) and an in-memory feed in the end-to-end tests
// (engine/__tests__/helpers/homebrewE2E.ts), so both run this same code.
import { AbilityMechanics } from '../engine/data/abilities';
import { ItemMechanics } from '../engine/data/items';
import { StatusMechanics, CustomStatusDurations } from '../engine/data/statuses';
import { WeatherMechanics, TerrainMechanics, HazardMechanics, RoomMechanics, SideConditionMechanics } from '../engine/data/fields';
import { TypeEffectiveness } from '../engine/TypeDictionary';
import { TrainerSkillMechanics } from '../engine/data/skills';
import { registryKey } from '../engine/data/registry';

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

const lower = (list: string[] | undefined) => (list || []).map((x) => x.toLowerCase());
const toTriggers = (data: any) => data.triggers || [];
const toTypeRelation = (data: any) => ({
  weak_to: lower(data.weak_to),
  resistant_to: lower(data.resistant_to),
  immune_to: lower(data.immune_to),
  strong_against: lower(data.strong_against),
  weak_against: lower(data.weak_against),
  no_effect_against: lower(data.no_effect_against),
  color_hex: data.color_hex,
  status_immunities: lower(data.status_immunities),
});

/** Starts every campaign listener; the returned function stops them and removes what they added. */
export function startHomebrewSync(subscribe: HomebrewSubscribe, onEnvNames: (names: EnvNames) => void = () => {}): () => void {
  // Each cleanup unsubscribes and deletes the keys that listener added to the global registries.
  const cleanups: (() => void)[] = [];

  // Mirror one subcollection into one registry, keyed by registryKey(name) ("Thorn Orb" -> "thorn-orb"); every
  // registry read goes through the same key (engine/data/registry.ts), so slugs, names and ids all find the entry.
  // A campaign entry named like an official one (an edited copy of Intimidate or confusion) replaces it while the
  // campaign is open; the official value is kept and put back when the entry is removed or the campaign closes.
  const syncRegistry = (subcollection: string, registry: Registry, toValue: (data: any) => any = toTriggers) => {
    const added = new Set<string>();
    const originals = new Map<string, any>();
    const docKeys = new Map<string, string>(); // docId -> key, so renames drop the old key
    const drop = (key: string) => {
      if (originals.has(key)) registry[key] = originals.get(key);
      else delete registry[key];
      originals.delete(key);
      added.delete(key);
    };
    const unsub = subscribe(subcollection, (changes) => {
      changes.forEach((change) => {
        const data = change.doc.data();
        const key = registryKey(data.name || change.doc.id);

        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = docKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) drop(oldKey);
        }

        if (change.type === 'added' || change.type === 'modified') {
          if (!added.has(key) && key in registry) originals.set(key, registry[key]);
          registry[key] = toValue(data);
          added.add(key);
          docKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          drop(key);
          docKeys.delete(change.doc.id);
        }
      });
    });
    cleanups.push(() => {
      unsub();
      [...added].forEach(drop);
    });
  };

  syncRegistry('custom_abilities', AbilityMechanics);
  syncRegistry('custom_items', ItemMechanics);
  syncRegistry('custom_conditions', StatusMechanics);
  // A condition's length (ConditionClinic durations panel), read through ruleHelpers statusDuration
  syncRegistry('custom_conditions', CustomStatusDurations, (data: any) => data.duration || undefined);
  syncRegistry('custom_side_conditions', SideConditionMechanics);
  syncRegistry('custom_hazards', HazardMechanics);
  // custom_moves are NOT mirrored into MoveMechanics: a homebrew move carries its own triggers in moves_details
  // (customMoveData), and moveOwnRules reads only those, so its rules count once (GAPS A2).
  syncRegistry('custom_types', TypeEffectiveness, toTypeRelation);
  syncRegistry('custom_skills', TrainerSkillMechanics);

  // Environments are special: data.type routes each doc to the weather, terrain or room registry,
  // and the names feed the custom weather/terrain/room lists.
  const envRegistries: Record<EnvType, Registry> = { weather: WeatherMechanics, terrain: TerrainMechanics, room: RoomMechanics };
  const envNames: Record<EnvType, Map<string, string>> = { weather: new Map(), terrain: new Map(), room: new Map() };
  const envAdded: Record<EnvType, Set<string>> = { weather: new Set(), terrain: new Set(), room: new Set() };
  const envDocKeys = new Map<string, { key: string, type: EnvType }>();

  const unsubEnv = subscribe('custom_environments', (changes) => {
    changes.forEach((change) => {
      const data = change.doc.data();
      const key = registryKey(data.name || change.doc.id);
      const type = data.type as EnvType;

      if (change.type === 'modified' || change.type === 'removed') {
        const old = envDocKeys.get(change.doc.id);
        if (old && envRegistries[old.type]) {
          delete envRegistries[old.type][old.key];
          envAdded[old.type].delete(old.key);
          envNames[old.type].delete(change.doc.id);
        }
      }

      if (change.type === 'added' || change.type === 'modified') {
        if (envRegistries[type]) {
          envRegistries[type][key] = data.triggers || [];
          envAdded[type].add(key);
          envNames[type].set(change.doc.id, data.name);
        }
        envDocKeys.set(change.doc.id, { key, type });
      } else if (change.type === 'removed') {
        envDocKeys.delete(change.doc.id);
      }
    });
    onEnvNames({
      weather: Array.from(envNames.weather.values()),
      terrain: Array.from(envNames.terrain.values()),
      room: Array.from(envNames.room.values()),
    });
  });
  cleanups.push(() => {
    unsubEnv();
    (Object.keys(envRegistries) as EnvType[]).forEach((type) => {
      envAdded[type].forEach((key) => { delete envRegistries[type][key]; });
    });
  });

  return () => cleanups.forEach((cleanup) => cleanup());
}
