import { useCallback, useEffect, useState } from 'react';
import { fetchMoveData } from '../utils/pokeApi/moves';

/**
 * Loads move data (PokéAPI + Showdown, or the campaign's homebrew moves) for the battle pages. Moves are fetched once
 * each; a move that fails to load is reported in `failed` (name -> error message) and is NOT replaced by a stand-in
 * move (Kendon, CLEANUP_PLAN answer 4): the page shows the error and `retry` tries the failed ones again.
 */
export function useMoveDetails(moveNames: string[], campaignId?: string) {
  const [details, setDetails] = useState<Record<string, any>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [attempt, setAttempt] = useState(0);
  const key = [...new Set(moveNames.filter(Boolean))].sort().join('|');

  useEffect(() => {
    const needed = key.split('|').filter(m => m && !details[m] && !failed[m]);
    if (needed.length === 0) return;
    let active = true;
    (async () => {
      const loaded: Record<string, any> = {};
      const errors: Record<string, string> = {};
      for (const m of needed) {
        try {
          loaded[m] = await fetchMoveData(m, campaignId);
        } catch (e) {
          errors[m] = e instanceof Error ? e.message : String(e);
        }
      }
      if (!active) return;
      if (Object.keys(loaded).length > 0) setDetails(prev => ({ ...prev, ...loaded }));
      if (Object.keys(errors).length > 0) setFailed(prev => ({ ...prev, ...errors }));
    })();
    return () => {
      active = false;
    };
    // details / failed are read only to skip moves already settled; re-running on them would refetch in a loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, campaignId, attempt]);

  const retry = useCallback(() => {
    setFailed({});
    setAttempt(n => n + 1);
  }, []);

  return { details, failed, retry };
}
