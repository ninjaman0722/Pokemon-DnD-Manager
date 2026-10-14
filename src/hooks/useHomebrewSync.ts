import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { AbilityMechanics } from '../engine/data/abilities';
import { ItemMechanics } from '../engine/data/items';
import { StatusMechanics, CustomStatusDurations } from '../engine/data/statuses';
import { WeatherMechanics, TerrainMechanics, HazardMechanics, RoomMechanics, SideConditionMechanics } from '../engine/data/fields';
import { MoveMechanics } from '../engine/data/MoveMechanics';
import { TypeEffectiveness } from '../engine/TypeDictionary';
import { TrainerSkillMechanics } from '../engine/data/skills';

type EnvType = 'weather' | 'terrain' | 'room';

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

export function useHomebrewSync(roomId: string | undefined) {
  const [customWeathers, setCustomWeathers] = useState<string[]>([]);
  const [customTerrains, setCustomTerrains] = useState<string[]>([]);
  const [customRooms, setCustomRooms] = useState<string[]>([]);

  useEffect(() => {
    if (!roomId || !db || Object.keys(db).length === 0) return;

    // Each cleanup unsubscribes and deletes the keys that listener added to the global registries.
    const cleanups: (() => void)[] = [];

    // Mirror campaigns/{roomId}/{subcollection} into one registry keyed by lowercased name.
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
      const unsub = onSnapshot(collection(db, 'campaigns', roomId, subcollection), (snap) => {
        snap.docChanges().forEach((change) => {
          const data = change.doc.data();
          const key = (data.name || change.doc.id).toLowerCase();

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
      }, (err) => console.error(`Error syncing ${subcollection}:`, err));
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
    syncRegistry('custom_moves', MoveMechanics);
    syncRegistry('custom_types', TypeEffectiveness, toTypeRelation);
    syncRegistry('custom_skills', TrainerSkillMechanics);

    // Environments are special: data.type routes each doc to the weather, terrain or room registry,
    // and the names feed the custom weather/terrain/room lists this hook returns.
    const envRegistries: Record<EnvType, Registry> = { weather: WeatherMechanics, terrain: TerrainMechanics, room: RoomMechanics };
    const envNames: Record<EnvType, Map<string, string>> = { weather: new Map(), terrain: new Map(), room: new Map() };
    const envAdded: Record<EnvType, Set<string>> = { weather: new Set(), terrain: new Set(), room: new Set() };
    const envDocKeys = new Map<string, { key: string, type: EnvType }>();

    const unsubEnv = onSnapshot(collection(db, 'campaigns', roomId, 'custom_environments'), (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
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
      setCustomWeathers(Array.from(envNames.weather.values()));
      setCustomTerrains(Array.from(envNames.terrain.values()));
      setCustomRooms(Array.from(envNames.room.values()));
    }, (err) => console.error("Error syncing custom environments rules:", err));
    cleanups.push(() => {
      unsubEnv();
      (Object.keys(envRegistries) as EnvType[]).forEach((type) => {
        envAdded[type].forEach((key) => { delete envRegistries[type][key]; });
      });
    });

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [roomId]);

  return { customWeathers, customTerrains, customRooms };
}
