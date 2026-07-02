import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { AbilityMechanics } from '../engine/data/abilities';
import { ItemMechanics } from '../engine/data/items';
import { StatusMechanics } from '../engine/data/statuses';
import { WeatherMechanics, TerrainMechanics, HazardMechanics, RoomMechanics } from '../engine/data/fields';
import { MoveMechanics } from '../engine/data/MoveMechanics';
import { TypeEffectiveness } from '../engine/TypeDictionary';
import { TrainerSkillMechanics } from '../engine/data/skills';

export function useHomebrewSync(roomId: string | undefined) {
  const [customWeathers, setCustomWeathers] = useState<string[]>([]);
  const [customTerrains, setCustomTerrains] = useState<string[]>([]);
  const [customRooms, setCustomRooms] = useState<string[]>([]);

  useEffect(() => {
    if (!roomId || !db || Object.keys(db).length === 0) return;

    const unsubs: (() => void)[] = [];

    // Track keys added to the global registries during the hook lifecycle
    const addedKeys = {
      abilities: new Set<string>(),
      items: new Set<string>(),
      statuses: new Set<string>(),
      weathers: new Set<string>(),
      terrains: new Set<string>(),
      rooms: new Set<string>(),
      hazards: new Set<string>(),
      moves: new Set<string>(),
      types: new Set<string>(),
      skills: new Set<string>(),
    };

    // Track names mapped by document ID for custom environments state and re-categorizations
    const envNames = {
      weather: new Map<string, string>(),
      terrain: new Map<string, string>(),
      room: new Map<string, string>(),
    };

    // Track docId -> key mappings to handle potential key renaming on modifications
    const abilityDocKeys = new Map<string, string>();
    const itemDocKeys = new Map<string, string>();
    const statusDocKeys = new Map<string, string>();
    const envDocKeys = new Map<string, { key: string, type: 'weather' | 'terrain' | 'room' }>();
    const hazardDocKeys = new Map<string, string>();
    const moveDocKeys = new Map<string, string>();
    const typeDocKeys = new Map<string, string>();
    const skillDocKeys = new Map<string, string>();

    // 1. Sync custom abilities
    const abRef = collection(db, 'campaigns', roomId, 'custom_abilities');
    const unsubAb = onSnapshot(abRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = abilityDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete AbilityMechanics[oldKey];
            addedKeys.abilities.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          AbilityMechanics[key] = data.triggers || [];
          addedKeys.abilities.add(key);
          abilityDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete AbilityMechanics[key];
          addedKeys.abilities.delete(key);
          abilityDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom abilities rules:", err));
    unsubs.push(unsubAb);

    // 2. Sync custom items
    const itemRef = collection(db, 'campaigns', roomId, 'custom_items');
    const unsubItem = onSnapshot(itemRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = itemDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete ItemMechanics[oldKey];
            addedKeys.items.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          ItemMechanics[key] = data.triggers || [];
          addedKeys.items.add(key);
          itemDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete ItemMechanics[key];
          addedKeys.items.delete(key);
          itemDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom items rules:", err));
    unsubs.push(unsubItem);

    // 3. Sync custom conditions (statuses)
    const condRef = collection(db, 'campaigns', roomId, 'custom_conditions');
    const unsubCond = onSnapshot(condRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = statusDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete StatusMechanics[oldKey];
            addedKeys.statuses.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          StatusMechanics[key] = data.triggers || [];
          addedKeys.statuses.add(key);
          statusDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete StatusMechanics[key];
          addedKeys.statuses.delete(key);
          statusDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom conditions rules:", err));
    unsubs.push(unsubCond);

    // 4. Sync custom environments (weather/terrain/room)
    const envRef = collection(db, 'campaigns', roomId, 'custom_environments');
    const unsubEnv = onSnapshot(envRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        const type = data.type as 'weather' | 'terrain' | 'room';
        
        if (change.type === 'modified' || change.type === 'removed') {
          const old = envDocKeys.get(change.doc.id);
          if (old) {
            if (old.type === 'weather') {
              delete WeatherMechanics[old.key];
              addedKeys.weathers.delete(old.key);
              envNames.weather.delete(change.doc.id);
            } else if (old.type === 'terrain') {
              delete TerrainMechanics[old.key];
              addedKeys.terrains.delete(old.key);
              envNames.terrain.delete(change.doc.id);
            } else if (old.type === 'room') {
              delete RoomMechanics[old.key];
              addedKeys.rooms.delete(old.key);
              envNames.room.delete(change.doc.id);
            }
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          const triggers = data.triggers || [];
          if (type === 'weather') {
            WeatherMechanics[key] = triggers;
            addedKeys.weathers.add(key);
            envNames.weather.set(change.doc.id, data.name);
          } else if (type === 'terrain') {
            TerrainMechanics[key] = triggers;
            addedKeys.terrains.add(key);
            envNames.terrain.set(change.doc.id, data.name);
          } else if (type === 'room') {
            RoomMechanics[key] = triggers;
            addedKeys.rooms.add(key);
            envNames.room.set(change.doc.id, data.name);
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
    unsubs.push(unsubEnv);

    // 5. Sync custom hazards
    const hazRef = collection(db, 'campaigns', roomId, 'custom_hazards');
    const unsubHaz = onSnapshot(hazRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = hazardDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete HazardMechanics[oldKey];
            addedKeys.hazards.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          HazardMechanics[key] = data.triggers || [];
          addedKeys.hazards.add(key);
          hazardDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete HazardMechanics[key];
          addedKeys.hazards.delete(key);
          hazardDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom hazards rules:", err));
    unsubs.push(unsubHaz);

    // 6. Sync custom moves
    const moveRef = collection(db, 'campaigns', roomId, 'custom_moves');
    const unsubMove = onSnapshot(moveRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = moveDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete MoveMechanics[oldKey];
            addedKeys.moves.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          MoveMechanics[key] = data.triggers || [];
          addedKeys.moves.add(key);
          moveDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete MoveMechanics[key];
          addedKeys.moves.delete(key);
          moveDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom moves rules:", err));
    unsubs.push(unsubMove);

    // 7. Sync custom types
    const typeRef = collection(db, 'campaigns', roomId, 'custom_types');
    const unsubType = onSnapshot(typeRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = typeDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete TypeEffectiveness[oldKey];
            addedKeys.types.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          TypeEffectiveness[key] = {
            weak_to: (data.weak_to || []).map((x: string) => x.toLowerCase()),
            resistant_to: (data.resistant_to || []).map((x: string) => x.toLowerCase()),
            immune_to: (data.immune_to || []).map((x: string) => x.toLowerCase()),
            strong_against: (data.strong_against || []).map((x: string) => x.toLowerCase()),
            weak_against: (data.weak_against || []).map((x: string) => x.toLowerCase()),
            no_effect_against: (data.no_effect_against || []).map((x: string) => x.toLowerCase()),
            color_hex: data.color_hex
          };
          addedKeys.types.add(key);
          typeDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete TypeEffectiveness[key];
          addedKeys.types.delete(key);
          typeDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom types effectiveness:", err));
    unsubs.push(unsubType);

    // 8. Sync custom trainer skills
    const skillRef = collection(db, 'campaigns', roomId, 'custom_skills');
    const unsubSkill = onSnapshot(skillRef, (snap) => {
      snap.docChanges().forEach((change) => {
        const data = change.doc.data();
        const key = (data.name || change.doc.id).toLowerCase();
        
        if (change.type === 'modified' || change.type === 'removed') {
          const oldKey = skillDocKeys.get(change.doc.id);
          if (oldKey && oldKey !== key) {
            delete TrainerSkillMechanics[oldKey];
            addedKeys.skills.delete(oldKey);
          }
        }

        if (change.type === 'added' || change.type === 'modified') {
          TrainerSkillMechanics[key] = data.triggers || [];
          addedKeys.skills.add(key);
          skillDocKeys.set(change.doc.id, key);
        } else if (change.type === 'removed') {
          delete TrainerSkillMechanics[key];
          addedKeys.skills.delete(key);
          skillDocKeys.delete(change.doc.id);
        }
      });
    }, (err) => console.error("Error syncing custom skills:", err));
    unsubs.push(unsubSkill);

    return () => {
      unsubs.forEach((unsub) => unsub());

      // Cleanup keys added to the global registries
      addedKeys.abilities.forEach((key) => { delete AbilityMechanics[key]; });
      addedKeys.items.forEach((key) => { delete ItemMechanics[key]; });
      addedKeys.statuses.forEach((key) => { delete StatusMechanics[key]; });
      addedKeys.weathers.forEach((key) => { delete WeatherMechanics[key]; });
      addedKeys.terrains.forEach((key) => { delete TerrainMechanics[key]; });
      addedKeys.rooms.forEach((key) => { delete RoomMechanics[key]; });
      addedKeys.hazards.forEach((key) => { delete HazardMechanics[key]; });
      addedKeys.moves.forEach((key) => { delete MoveMechanics[key]; });
      addedKeys.types.forEach((key) => { delete TypeEffectiveness[key]; });
      addedKeys.skills.forEach((key) => { delete TrainerSkillMechanics[key]; });
    };
  }, [roomId]);

  return { customWeathers, customTerrains, customRooms };
}
