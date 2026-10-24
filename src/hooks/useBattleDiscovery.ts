import { useEffect, useRef } from 'react';
import { updateTrainer } from '../firebase/db';
import { battleHomebrewIds, discoveryUpdate } from '../utils/discovery';

/**
 * The DM's battle page records the homebrew its players have seen (TARGET Decision 3): what is on the field and the
 * moves queued this round are written to each player trainer's `discovered` map, so their compendium lists it.
 * Only the DM page writes it; firestore.rules keeps players off the field.
 */
export function useBattleDiscovery(session: any, onField: any[], trainers: any[]) {
  const written = useRef(new Set<string>());
  const seen = session?.combat_active === false ? [] : battleHomebrewIds(onField, session);
  const seenKey = seen.join(',');
  const playerTrainerIds: string[] = session?.playerTrainerIds || [];

  useEffect(() => {
    if (!seenKey) return;
    const ids = seenKey.split(',');
    for (const id of playerTrainerIds) {
      const trainer = trainers.find(t => t.id === id);
      if (!trainer?.user_id) continue;
      const update = discoveryUpdate(trainer, ids.filter(x => !written.current.has(`${id}:${x}`)));
      if (!update) continue;
      Object.keys(update).forEach(k => written.current.add(`${id}:${k.slice('discovered.'.length)}`));
      updateTrainer(id, update as any).catch(err => console.error('Failed to record discoveries', err));
    }
  }, [seenKey, playerTrainerIds.join(','), trainers]); // eslint-disable-line react-hooks/exhaustive-deps
}
