import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { fetchItemList } from '../utils/pokeApi/items';
import { fetchMoveList } from '../utils/pokeApi/moves';
import { fetchTypes } from '../utils/pokeApi/pokemon';
import { fieldOptions } from '../engine/fieldOptions';
import { AbilityMechanics } from '../engine/data/abilities';
import { SideConditionMechanics } from '../engine/data/fields';
import { TrainerSkillMechanics } from '../engine/data/skills';
import { officialEntry } from '../engine/data/registry';
import { displayName, rememberLabels } from '../utils/slug';
import type { RefKind } from '../engine/rules/RuleDictionary';

type Source = RefKind | 'move_category';

// Official ids for lists PokeAPI doesn't provide. Statuses are the engine names (`statusId` reads any spelling).
const DEFAULT_LISTS: Partial<Record<Source, string[]>> = {
  status: ['Burn', 'Freeze', 'Paralysis', 'Poison', 'Badly Poison', 'Sleep', 'Confusion', 'Flinch'],
  hazard: ['Stealth Rock', 'Spikes', 'Toxic Spikes', 'Sticky Web'],
};
const MOVE_CATEGORIES = ['Physical', 'Special', 'Status', 'Any'];
// Official ids read from the engine's own registries (computed once, before any campaign overlay)
const officialKeys = (registry: Record<string, unknown>) => Object.keys(registry).filter(k => officialEntry(registry, k) !== undefined);
const ENGINE_LISTS: Partial<Record<Source, () => string[]>> = {
  ability: () => officialKeys(AbilityMechanics),
  side_condition: () => officialKeys(SideConditionMechanics),
  skill: () => officialKeys(TrainerSkillMechanics),
};

// The campaign subcollection whose docs extend each list. Environments carry a type (weather/terrain/room).
const CUSTOM_COLLECTION: Partial<Record<Source, string>> = {
  weather: 'custom_environments',
  terrain: 'custom_environments',
  room: 'custom_environments',
  status: 'custom_conditions',
  type: 'custom_types',
  item: 'custom_items',
  hazard: 'custom_hazards',
  side_condition: 'custom_side_conditions',
  ability: 'custom_abilities',
  species: 'custom_pokemon',
  move: 'custom_moves',
  skill: 'custom_skills',
};

/** Sorted by label, without duplicates (an override shares its official id). */
const sortedUnique = (list: string[]) => {
  const seen = new Set<string>();
  return list.filter(id => id && !seen.has(id.toLowerCase()) && seen.add(id.toLowerCase())).sort((a, b) => displayName(a).localeCompare(displayName(b)));
};

/**
 * Options for a rule-builder picker: entity ids (official slug or engine name, homebrew 'hb-…'; IDS_PLAN phase 2).
 * Show them with displayName. Official ids come from PokeAPI (fetchCached caches them) or the engine data; the
 * campaign's homebrew ids are kept live with a Firestore listener.
 */
export function useDynamicList(source: Source, campaignId?: string) {
  const [official, setOfficial] = useState<string[]>([]);
  const [customDocs, setCustomDocs] = useState<{ id: string; type?: string }[]>([]);

  useEffect(() => {
    const load = source === 'item' ? fetchItemList(2000) : source === 'type' ? fetchTypes() : source === 'move' ? fetchMoveList(1000) : undefined;
    if (!load) return;
    let active = true;
    load.then((list) => { if (active) setOfficial(list); });
    return () => { active = false; };
  }, [source]);

  useEffect(() => {
    const subcollection = CUSTOM_COLLECTION[source];
    if (!subcollection || !campaignId || !db || Object.keys(db).length === 0) return;
    const unsub = onSnapshot(
      collection(db, 'campaigns', campaignId, subcollection),
      (snap) => {
        const list = snap.docs.map((doc) => ({ id: doc.id, name: doc.data().name, type: doc.data().type }));
        rememberLabels(list);
        setCustomDocs(list);
      },
      (err) => console.error(`Error syncing ${subcollection}:`, err)
    );
    return () => {
      unsub();
      setCustomDocs([]);
    };
  }, [source, campaignId]);

  const custom = customDocs.map((d) => d.id);
  switch (source) {
    case 'weather': case 'terrain': case 'room': // same field list, filtered by kind
      return fieldOptions(source, customDocs.filter((d) => d.type === source).map((d) => d.id));
    case 'move_category':
      return MOVE_CATEGORIES;
    default:
      return sortedUnique([...(DEFAULT_LISTS[source] || ENGINE_LISTS[source]?.() || []), ...official, ...custom]);
  }
}
