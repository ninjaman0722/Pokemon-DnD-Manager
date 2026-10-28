// Items, pockets and categories from PokéAPI or the campaign's custom items.

import { fetchCached } from './cache';
import { getCustomList } from '../../firebase/db';
import { displayName } from '../slug';

export const fetchItemList = async (limit = 2000, campaignId?: string) => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/item?limit=${limit}`);
    const officialItems = data.results
      .map((i: { name: string, url: string }) => i.name)
      .filter((name: string) => !name.match(/^(tm|tr|hm)\d+/i));

    let list = officialItems;
    if (campaignId) {
      const customItems = await getCustomList(campaignId, 'items');
      const customIds = customItems.map((i: any) => i.id);
      list = [...new Set([...customIds, ...officialItems])];
    }
    // Ids (official slug, homebrew 'hb-…'); show them with displayName
    return list.sort((a: string, b: string) => displayName(a).localeCompare(displayName(b)));
  } catch (error) {
    console.error("Failed to fetch item list", error);
    return [];
  }
};

export const fetchItemData = async (name: string, campaignId?: string) => {
  try {
    const cleanName = name.toLowerCase().trim();
    if (campaignId) {
      const customItems = await getCustomList(campaignId, 'items');
      const customItem = customItems.find((i: any) => i.id === name);
      if (customItem) {
        return {
          id: customItem.id,
          name: customItem.name,
          sprite_url: customItem.sprite_url,
          category: customItem.category,
          effect_text: customItem.effect_text,
          modifiers: customItem.modifiers,
          triggers: customItem.triggers,
          evolution_item: customItem.evolution_item === true
        };
      }
    }

    const data = await fetchCached(`https://pokeapi.co/api/v2/item/${cleanName.replace(/\s/g, '-')}`);
    return {
      id: data.name,
      name: data.name.replace(/-/g, ' '),
      sprite_url: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${data.name}.png`,
      category: data.category.name,
      effect_text: data.effect_entries.find((e: any) => e.language.name === 'en')?.short_effect || ""
    };
  } catch (error) {
    console.error("Error fetching item data:", error);
    throw error;
  }
};

export const fetchItemPockets = async () => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/item-pocket?limit=20`);
    return data.results.map((p: { name: string, url: string }) => p.name);
  } catch (error) {
    console.error("Error fetching item pockets:", error);
    return [];
  }
};

export const fetchItemCategories = async () => {
  try {
    const data = await fetchCached(`https://pokeapi.co/api/v2/item-category?limit=100`);
    
    return Promise.all(data.results.map(async (c: { name: string, url: string }) => {
      const catData = await fetchCached(c.url);
      return {
        name: catData.name,
        pocket: catData.pocket.name,
        items: (catData.items || []).map((i: { name: string }) => i.name) as string[]
      };
    }));
  } catch (error) {
    console.error("Error fetching item categories:", error);
    return [];
  }
};

// Official item id -> its PokéAPI category, from the /item-category docs (each lists its items); built once
let itemCategoryMap: Promise<Record<string, string>> | undefined;
export const fetchItemCategoryMap = (): Promise<Record<string, string>> => {
  itemCategoryMap ??= fetchItemCategories().then(cats => {
    const map: Record<string, string> = Object.fromEntries(cats.flatMap(c => c.items.map(item => [item, c.name])));
    if (!cats.length) itemCategoryMap = undefined; // failed fetch: try again next time
    return map;
  });
  return itemCategoryMap;
};

/** An item's buy price from PokéAPI data: the old flat `cost`, else the newest version group's `prices[].purchase_price`
 *  (PokéAPI replaced `cost` with per-game `prices` in 2026, and many items have none yet). */
export const itemCostOf = (data: { cost?: unknown; prices?: { purchase_price?: unknown }[] } | null | undefined): number | undefined => {
  const cost = Number(data?.cost);
  if (data?.cost !== undefined && data?.cost !== null && Number.isFinite(cost)) return cost;
  const priced = (data?.prices || []).map(p => Number(p?.purchase_price)).filter(n => Number.isFinite(n) && n > 0);
  return priced.length ? priced[priced.length - 1] : undefined;
};

/** PokéAPI's buy price for an official item; undefined for homebrew, unpriced items or on failure (shops then default to 0). */
export const fetchItemCost = async (id: string): Promise<number | undefined> => {
  if (!id || id.startsWith('hb-') || id.startsWith('tm-')) return undefined;
  try {
    return itemCostOf(await fetchCached(`https://pokeapi.co/api/v2/item/${id}`));
  } catch {
    return undefined;
  }
};
