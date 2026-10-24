import { useDynamicList } from './useDynamicList';
import { isHomebrewId } from '../utils/slug';

/** The statuses a DM sets by hand, as the engine stores them (statusId reads any spelling). */
export const OFFICIAL_STATUSES = ['Burned', 'Paralyzed', 'Poisoned', 'Badly Poisoned', 'Asleep', 'Frozen', 'Confused'];

/**
 * Every hand status picker's options (Add / Edit Pokémon, the battle Manage panel): the official statuses, then the
 * campaign's own from the Status editor ('hb-…' ids, kept live). Show a value with displayName.
 */
export function useStatusOptions(campaignId?: string) {
  const custom = useDynamicList('status', campaignId).filter(isHomebrewId);
  return { official: OFFICIAL_STATUSES, custom, all: [...OFFICIAL_STATUSES, ...custom] };
}
