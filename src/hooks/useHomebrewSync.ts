import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { startHomebrewSync, type EnvNames } from './homebrewSync';

/** Mirrors the campaign's homebrew into the engine registries while mounted (logic: homebrewSync.ts). */
export function useHomebrewSync(roomId: string | undefined) {
  const [envNames, setEnvNames] = useState<EnvNames>({ weather: [], terrain: [], room: [] });

  useEffect(() => {
    if (!roomId || !db || Object.keys(db).length === 0) return;
    return startHomebrewSync(
      (subcollection, onChanges) => onSnapshot(collection(db, 'campaigns', roomId, subcollection),
        (snap) => onChanges(snap.docChanges()),
        (err) => console.error(`Error syncing ${subcollection}:`, err)),
      setEnvNames
    );
  }, [roomId]);

  return { customWeathers: envNames.weather, customTerrains: envNames.terrain, customRooms: envNames.room };
}
