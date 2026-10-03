import { useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAppDispatch, useAppSelector } from '../store/redux/store';
import { fetchAllPokeApiData } from '../store/redux/pokeApiSlice';
import { setHomebrewData } from '../store/redux/homebrewSlice';

// Shared registry for reference-counted subscriptions keyed by campaign ID to avoid listener clashes
const subscriptionRegistry: Record<string, { refCount: number; unsubs: (() => void)[] }> = {};

export function useDynamicList(
  source: 'weather' | 'status' | 'type' | 'item' | 'hazard' | 'move_category' | 'terrain',
  campaignId?: string
) {
  const dispatch = useAppDispatch();

  // Selected lists from Redux
  const officialItems = useAppSelector((state) => state.pokeApi.items);
  const officialTypes = useAppSelector((state) => state.pokeApi.types);
  const hasPokeApiLoaded = useAppSelector((state) => state.pokeApi.hasLoaded);
  const isPokeApiLoading = useAppSelector((state) => state.pokeApi.isLoading);

  const homebrew = useAppSelector((state) => state.homebrew);

  // 1. Fetch official lists on startup if not loaded
  useEffect(() => {
    if (!hasPokeApiLoaded && !isPokeApiLoading) {
      dispatch(fetchAllPokeApiData());
    }
  }, [hasPokeApiLoaded, isPokeApiLoading, dispatch]);

  // 2. Setup real-time shared listeners for campaign homebrew data
  useEffect(() => {
    if (!campaignId || !db || Object.keys(db).length === 0) return;

    if (!subscriptionRegistry[campaignId]) {
      const itemsRef = collection(db, 'campaigns', campaignId, 'custom_items');
      const typesRef = collection(db, 'campaigns', campaignId, 'custom_types');
      const hazardsRef = collection(db, 'campaigns', campaignId, 'custom_hazards');
      const conditionsRef = collection(db, 'campaigns', campaignId, 'custom_conditions');
      const environmentsRef = collection(db, 'campaigns', campaignId, 'custom_environments');

      let customItems: string[] = [];
      let customTypes: string[] = [];
      let customHazard: string[] = [];
      let customStatus: string[] = [];
      let customWeather: string[] = [];

      const updateStore = () => {
        dispatch(
          setHomebrewData({
            campaignId,
            customItems,
            customTypes,
            customHazard,
            customStatus,
            customWeather
          })
        );
      };

      const unsubItems = onSnapshot(itemsRef, (snap) => {
        customItems = snap.docs.map((doc) => doc.data().name || doc.id);
        updateStore();
      }, (err) => console.error("Error syncing custom items:", err));

      const unsubTypes = onSnapshot(typesRef, (snap) => {
        customTypes = snap.docs.map((doc) => doc.data().name || doc.id);
        updateStore();
      }, (err) => console.error("Error syncing custom types:", err));

      const unsubHazards = onSnapshot(hazardsRef, (snap) => {
        customHazard = snap.docs.map((doc) => doc.data().name || doc.id);
        updateStore();
      }, (err) => console.error("Error syncing custom hazards:", err));

      const unsubConditions = onSnapshot(conditionsRef, (snap) => {
        customStatus = snap.docs.map((doc) => doc.data().name || doc.id);
        updateStore();
      }, (err) => console.error("Error syncing custom conditions:", err));

      const unsubEnvironments = onSnapshot(environmentsRef, (snap) => {
        customWeather = snap.docs.map((doc) => doc.data().name || doc.id);
        updateStore();
      }, (err) => console.error("Error syncing custom environments:", err));

      subscriptionRegistry[campaignId] = {
        refCount: 1,
        unsubs: [unsubItems, unsubTypes, unsubHazards, unsubConditions, unsubEnvironments]
      };
    } else {
      subscriptionRegistry[campaignId].refCount++;
    }

    return () => {
      if (subscriptionRegistry[campaignId]) {
        subscriptionRegistry[campaignId].refCount--;
        if (subscriptionRegistry[campaignId].refCount <= 0) {
          subscriptionRegistry[campaignId].unsubs.forEach(unsub => unsub());
          delete subscriptionRegistry[campaignId];
        }
      }
    };
  }, [campaignId, dispatch]);

  // 3. Select and merge official & homebrew lists based on current source
  switch (source) {
    case 'weather': {
      const list = [...homebrew.defaultWeather, ...homebrew.customWeather];
      return [...new Set(list)].sort((a, b) => a.localeCompare(b));
    }
    case 'status': {
      const list = [...homebrew.defaultStatus, ...homebrew.customStatus];
      return [...new Set(list)].sort((a, b) => a.localeCompare(b));
    }
    case 'type': {
      const list = [...officialTypes, ...homebrew.customTypes];
      const titleCased = list.map(t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
      return [...new Set(titleCased)].sort((a, b) => a.localeCompare(b));
    }
    case 'item': {
      const list = [...officialItems, ...homebrew.customItems];
      const titleCased = list.map(i =>
        i.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
      );
      return [...new Set(titleCased)].sort((a, b) => a.localeCompare(b));
    }
    case 'hazard': {
      const list = [...homebrew.defaultHazard, ...homebrew.customHazard];
      return [...new Set(list)].sort((a, b) => a.localeCompare(b));
    }
    case 'move_category': {
      return homebrew.defaultMoveCategory;
    }
    case 'terrain': {
      return ['Electric Terrain', 'Grassy Terrain', 'Misty Terrain', 'Psychic Terrain', 'None'];
    }
    default:
      return [];
  }
}
