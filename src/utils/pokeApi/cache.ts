// PokéAPI responses cached by URL, and each campaign's custom Pokémon list (one Firestore read shared by lookups).

import { getCustomList } from '../../firebase/db';

// Global cache objects to optimize loading and prevent network issues
const apiCache: Record<string, any> = {};

// Custom Pokémon per campaign. Holds the promise so parallel lookups share one read.
const customPokemonCache = new Map<string, Promise<any[]>>();

export const fetchCached = async (url: string) => {
  if (apiCache[url]) return apiCache[url];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  apiCache[url] = data;
  return data;
};

export const getCachedCustomPokemonList = (campaignId: string) => {
  let list = customPokemonCache.get(campaignId);
  if (!list) {
    list = getCustomList(campaignId, 'pokemon');
    list.catch(() => customPokemonCache.delete(campaignId));
    customPokemonCache.set(campaignId, list);
  }
  return list;
};

// Call after saving or deleting a custom Pokémon so the next lookup re-reads Firestore.
export const clearCustomPokemonCache = (campaignId: string) => customPokemonCache.delete(campaignId);
