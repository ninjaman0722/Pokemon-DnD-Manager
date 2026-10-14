import { useEffect, useState } from 'react';
import { getCustomList } from '../firebase/db';

/** The campaign's homebrew abilities (buildCombatants matches them to each Pokémon's ability_id). */
export function useCustomAbilities(campaignId?: string) {
  const [customAbilities, setCustomAbilities] = useState<any[]>([]);
  useEffect(() => {
    if (!campaignId) return;
    let active = true;
    getCustomList(campaignId, 'abilities')
      .then(list => { if (active) setCustomAbilities(list); })
      .catch(err => console.error('Failed to load custom abilities', err));
    return () => {
      active = false;
    };
  }, [campaignId]);
  return customAbilities;
}
