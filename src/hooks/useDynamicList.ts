import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { fetchItemList, fetchTypes } from '../utils/pokeApi';

type Source = 'weather' | 'status' | 'type' | 'item' | 'hazard' | 'move_category' | 'terrain';

// Built-in names for lists PokeAPI doesn't provide.
const DEFAULT_LISTS: Partial<Record<Source, string[]>> = {
  weather: ['Clear', 'Rain', 'Harsh Sunlight', 'Sandstorm', 'Hail', 'Snow'],
  status: ['Burn', 'Freeze', 'Paralysis', 'Poison', 'Badly Poison', 'Sleep', 'Confusion', 'Flinch'],
  hazard: ['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'],
};
const MOVE_CATEGORIES = ['Physical', 'Special', 'Status', 'Any'];
const TERRAINS = ['Electric Terrain', 'Grassy Terrain', 'Misty Terrain', 'Psychic Terrain', 'None'];

// The campaign subcollection whose doc names extend each list.
const CUSTOM_COLLECTION: Partial<Record<Source, string>> = {
  weather: 'custom_environments',
  status: 'custom_conditions',
  type: 'custom_types',
  item: 'custom_items',
  hazard: 'custom_hazards',
};

const sortedUnique = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b));

// Option list for a rule-builder dropdown: built-in or PokeAPI names (fetchCached caches them)
// plus the campaign's homebrew names, kept live with a Firestore listener.
export function useDynamicList(source: Source, campaignId?: string) {
  const [official, setOfficial] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);

  useEffect(() => {
    if (source !== 'item' && source !== 'type') return;
    let active = true;
    (source === 'item' ? fetchItemList(2000) : fetchTypes()).then((list) => {
      if (active) setOfficial(list);
    });
    return () => { active = false; };
  }, [source]);

  useEffect(() => {
    const subcollection = CUSTOM_COLLECTION[source];
    if (!subcollection || !campaignId || !db || Object.keys(db).length === 0) return;
    const unsub = onSnapshot(
      collection(db, 'campaigns', campaignId, subcollection),
      (snap) => setCustom(snap.docs.map((doc) => doc.data().name || doc.id)),
      (err) => console.error(`Error syncing ${subcollection}:`, err)
    );
    return () => {
      unsub();
      setCustom([]);
    };
  }, [source, campaignId]);

  switch (source) {
    case 'type':
      return sortedUnique([...official, ...custom].map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()));
    case 'item':
      return sortedUnique([...official, ...custom].map((i) =>
        i.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
      ));
    case 'move_category':
      return MOVE_CATEGORIES;
    case 'terrain':
      return TERRAINS;
    default:
      return sortedUnique([...(DEFAULT_LISTS[source] || []), ...custom]);
  }
}
