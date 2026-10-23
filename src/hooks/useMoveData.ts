import { useEffect, useState } from 'react';
import { fetchMoveData } from '../utils/pokeApi/moves';

/** Move details keyed by move id, fetched once per id. Missing entries are still loading (or failed). */
/** Move data by id; `campaignId` lets homebrew move ids ('hb-…') load from the campaign. */
export function useMoveData(moveIds: (string | null)[] | undefined, campaignId?: string) {
  const [data, setData] = useState<Record<string, any>>({});
  const key = (moveIds || []).filter(Boolean).join('|');

  useEffect(() => {
    let alive = true;
    for (const id of key ? key.split('|') : []) {
      fetchMoveData(id, campaignId)
        .then((move) => { if (alive && move) setData((prev) => (prev[id] ? prev : { ...prev, [id]: move })); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [key, campaignId]);

  return data;
}
