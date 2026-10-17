import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { fetchItemList } from '../utils/pokeApi/items';
import { fetchTypes } from '../utils/pokeApi/pokemon';
import { fieldOptions } from '../engine/fieldOptions';

type Source = 'weather' | 'status' | 'type' | 'item' | 'hazard' | 'move_category' | 'terrain';

// Built-in names for lists PokeAPI doesn't provide.
const DEFAULT_LISTS: Partial<Record<Source, string[]>> = {
  status: ['Burn', 'Freeze', 'Paralysis', 'Poison', 'Badly Poison', 'Sleep', 'Confusion', 'Flinch'],
  hazard: ['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'],
};
const MOVE_CATEGORIES = ['Physical', 'Special', 'Status', 'Any'];

// The campaign subcollection whose doc names extend each list. Environments carry a type (weather/terrain/room).
const CUSTOM_COLLECTION: Partial<Record<Source, string>> = {
  weather: 'custom_environments',
  terrain: 'custom_environments',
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
  const [customDocs, setCustomDocs] = useState<{ name: string; type?: string }[]>([]);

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
      (snap) => setCustomDocs(snap.docs.map((doc) => ({ name: doc.data().name || doc.id, type: doc.data().type }))),
      (err) => console.error(`Error syncing ${subcollection}:`, err)
    );
    return () => {
      unsub();
      setCustomDocs([]);
    };
  }, [source, campaignId]);

  const custom = customDocs.map((d) => d.name);
  switch (source) {
    case 'weather': case 'terrain': // same field list, filtered by source
      return fieldOptions(source, customDocs.filter((d) => d.type === source).map((d) => d.name));
    case 'type':
      return sortedUnique([...official, ...custom].map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()));
    case 'item':
      return sortedUnique([...official, ...custom].map((i) =>
        i.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
      ));
    case 'move_category':
      return MOVE_CATEGORIES;
    default:
      return sortedUnique([...(DEFAULT_LISTS[source] || []), ...custom]);
  }
}
