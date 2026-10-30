// The app's overworld weather list (constants/trainer DEFAULT_WEATHER_OPTIONS, whose values feed evolution checks),
// then the campaign's homebrew weathers by name. One list for Trainer Manager and encounter conditions.
import { useMemo } from 'react';
import { DEFAULT_WEATHER_OPTIONS } from '../constants/trainer';
import { useDynamicList } from './useDynamicList';
import { displayName, isHomebrewId } from '../utils/slug';

export function useWeatherOptions(campaignId?: string): { value: string; label: string }[] {
  const weatherIds = useDynamicList('weather', campaignId);
  return useMemo(() => [
    ...DEFAULT_WEATHER_OPTIONS,
    ...weatherIds.filter(isHomebrewId).map(id => ({ value: id, label: displayName(id) })),
  ], [weatherIds]);
}
